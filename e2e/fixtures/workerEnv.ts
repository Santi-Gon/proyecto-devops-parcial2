import { spawn, type ChildProcess, exec } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { promisify } from 'util';
import { chromium, expect } from '@playwright/test';

const execAsync = promisify(exec);

export interface ApiUser {
  id: number;
  name: string;
  email: string;
  role: string;
  status: string;
}

export function unique(prefix = 'e2e'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Per-worker isolated environment.
 *
 * Each Playwright worker gets:
 * - a dedicated temp directory
 * - a fresh SQLite database
 * - a unique backend port and session secret
 * - a dedicated Vite dev server proxying to that backend
 * - a worker-specific admin storageState
 */
export class WorkerEnvironment {
  readonly parallelIndex: number;
  readonly backendPort: number;
  readonly frontendPort: number;
  readonly backendUrl: string;
  readonly frontendUrl: string;
  readonly tempDir: string;
  readonly adminStorageStatePath: string;
  readonly regularUserStorageStatePath: string;
  readonly adminEmail: string;
  readonly adminPassword: string;

  private backendProc?: ChildProcess;
  private frontendProc?: ChildProcess;
  private backendLog?: fs.WriteStream;
  private frontendLog?: fs.WriteStream;

  constructor(parallelIndex: number) {
    this.parallelIndex = parallelIndex;
    this.backendPort = 3000 + parallelIndex;
    this.frontendPort = 5173 + parallelIndex;
    this.backendUrl = `http://localhost:${this.backendPort}`;
    this.frontendUrl = `http://localhost:${this.frontendPort}`;
    this.tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `e2e-worker-${parallelIndex}-`));
    this.adminStorageStatePath = path.join(this.tempDir, 'admin-storage.json');
    this.regularUserStorageStatePath = path.join(this.tempDir, 'regular-user-storage.json');
    this.adminEmail = 'admin@uteq.edu.mx';
    this.adminPassword = 'Admin1234';
  }

  async start(): Promise<void> {
    await this.startBackend();
    await this.startFrontend();
    await this.createAdminStorageState();
    await this.createRegularUserStorageState();
  }

  async stop(): Promise<void> {
    await this.killProcess(this.frontendProc, 'frontend');
    await this.killProcess(this.backendProc, 'backend');
    this.backendLog?.destroy();
    this.frontendLog?.destroy();
    try {
      fs.rmSync(this.tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors; OS will reclaim temp files eventually
    }
  }

  private async startBackend(): Promise<void> {
    const backendDir = path.resolve(__dirname, '..', '..', 'backend');
    const dbPath = path.join(this.tempDir, 'app.db');

    this.backendProc = spawn('node', ['src/server.js'], {
      cwd: backendDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(this.backendPort),
        DB_PATH: dbPath,
        SESSION_SECRET: `e2e-session-secret-${this.parallelIndex}-${unique()}`,
        ADMIN_EMAIL: this.adminEmail,
        ADMIN_PASSWORD: this.adminPassword,
        ADMIN_NAME: 'Administrator',
        OTEL_SDK_DISABLED: 'true',
        FRONTEND_URL: this.frontendUrl,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.backendLog = fs.createWriteStream(path.join(this.tempDir, 'backend.log'), { flags: 'a' });
    this.backendProc.stdout?.pipe(this.backendLog);
    this.backendProc.stderr?.pipe(this.backendLog);

    try {
      await this.waitForUrl(`${this.backendUrl}/health`, 'backend');
    } catch (err) {
      throw new Error(
        `Backend failed to start on worker ${this.parallelIndex}: ${(err as Error).message}`,
      );
    }
  }

  private async startFrontend(): Promise<void> {
    const frontendDir = path.resolve(__dirname, '..', '..', 'frontend');
    const viteBin = path.join(
      frontendDir,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'vite.cmd' : 'vite',
    );

    this.frontendProc = spawn(viteBin, ['--port', String(this.frontendPort), '--strictPort'], {
      cwd: frontendDir,
      shell: process.platform === 'win32',
      env: {
        ...process.env,
        VITE_API_TARGET: this.backendUrl,
        BROWSER: 'none',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.frontendLog = fs.createWriteStream(path.join(this.tempDir, 'frontend.log'), { flags: 'a' });
    this.frontendProc.stdout?.pipe(this.frontendLog);
    this.frontendProc.stderr?.pipe(this.frontendLog);

    try {
      await this.waitForUrl(this.frontendUrl, 'frontend');
    } catch (err) {
      throw new Error(
        `Frontend failed to start on worker ${this.parallelIndex}: ${(err as Error).message}`,
      );
    }
  }

  private async waitForUrl(url: string, name: string, timeout = 30_000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
        if (res.ok) return;
      } catch {
        // server not ready yet
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`${name} at ${url} did not become ready within ${timeout}ms`);
  }

  private async killProcess(proc: ChildProcess | undefined, name: string): Promise<void> {
    if (!proc || proc.killed || proc.pid === undefined) return;

    return new Promise((resolve) => {
      const pid = proc.pid!;
      let resolved = false;

      const done = () => {
        if (resolved) return;
        resolved = true;
        resolve();
      };

      proc.on('exit', done);
      proc.on('error', done);

      if (process.platform === 'win32') {
        exec(`taskkill /pid ${pid} /T /F`, () => {
          // Give the process a moment to terminate before falling back.
          setTimeout(done, 2_000);
        });
      } else {
        try {
          process.kill(-pid, 'SIGTERM');
        } catch {
          // ignore
        }
        setTimeout(() => {
          try {
            process.kill(-pid, 'SIGKILL');
          } catch {
            // ignore
          }
          done();
        }, 1_500);
      }
    });
  }

  private async createAdminStorageState(): Promise<void> {
    const browser = await chromium.launch();
    const context = await browser.newContext({ baseURL: this.frontendUrl });
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.getByPlaceholder('admin@uteq.edu.mx').fill(this.adminEmail);
      await page.locator('input[type="password"]').fill(this.adminPassword);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
      await context.storageState({ path: this.adminStorageStatePath });
    } finally {
      await browser.close();
    }
  }

  private async createRegularUserStorageState(): Promise<void> {
    const user = await this.apiCreateUser({ role: 'USER' });
    const browser = await chromium.launch();
    const context = await browser.newContext({ baseURL: this.frontendUrl });
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.getByPlaceholder('admin@uteq.edu.mx').fill(user.email);
      await page.locator('input[type="password"]').fill('Passw0rd1');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
      await context.storageState({ path: this.regularUserStorageStatePath });
    } finally {
      await browser.close();
    }
  }

  async apiCreateUser(overrides: Record<string, string> = {}): Promise<ApiUser> {
    const token = unique();
    const data = {
      name: `E2E User ${token}`,
      email: `${token}@test.local`,
      password: 'Passw0rd1',
      role: 'USER',
      ...overrides,
    };

    const cookie = await this.adminCookie();
    const res = await fetch(`${this.backendUrl}/api/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Create user failed: ${res.status} ${body}`);
    }
    const body = await res.json();
    return body.data.user;
  }

  async apiCleanupNonAdminUsers(): Promise<void> {
    const cookie = await this.adminCookie();
    const listRes = await fetch(`${this.backendUrl}/api/users?limit=100`, {
      headers: { Cookie: cookie },
    });
    const body = await listRes.json();
    const users = body.data.data as ApiUser[];
    await Promise.all(
      users
        .filter((user) => user.email.toLowerCase() !== this.adminEmail.toLowerCase())
        .map((user) =>
          fetch(`${this.backendUrl}/api/users/${user.id}`, {
            method: 'DELETE',
            headers: { Cookie: cookie },
          }),
        ),
    );
  }

  private async adminCookie(): Promise<string> {
    const loginRes = await fetch(`${this.backendUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: this.adminEmail, password: this.adminPassword }),
    });
    if (!loginRes.ok) {
      throw new Error(`Admin login failed: ${loginRes.status}`);
    }
    return loginRes.headers.get('set-cookie') || '';
  }
}
