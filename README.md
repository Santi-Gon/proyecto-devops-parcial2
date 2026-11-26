# DevOps Evaluación — Login + CRUD Users (CI/CD & Observability)

Minimal, production-grade full-stack app:

- **Backend** (`/backend`): Node.js + Express + better-sqlite3 + bcryptjs + express-session,
  OpenTelemetry OTLP export to OpenObserve. Entry point `src/server.js` (API only) and
  `src/serveStatic.js` (API + built frontend static assets).
- **Frontend** (`/frontend`): React + Vite + TypeScript + Tailwind (iPhone Liquid Glass UI).
- **E2E** (`/e2e`): Playwright (fullyParallel, `workers: 2`), auto-starts backend `:3000` and Vite `:5173`.

Everything runs within free tiers: AWS `t3.micro`, Docker Hub free tier, GitHub Actions free minutes,
self-hosted OpenObserve.

---

## 1. Local development

### Backend

```bash
cd backend
npm install
npm start          # http://localhost:3001  (PORT env overrides)
npm test           # Jest + Supertest (71 tests)
```

Env vars (see `backend/.env.example`): `PORT` (default 3001), `DB_PATH` (default `./data/app.db`),
`SESSION_SECRET`, `COOKIE_SECURE` (`false` by default so HTTP sessions work; set `true` behind TLS),
`ADMIN_*` (seed), OpenObserve OTLP vars.

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (dev proxy -> http://localhost:3000)
npm run build      # outputs to frontend/dist
```

The dev proxy forwards `/api` and `/health` to `http://localhost:3000` (`VITE_API_TARGET`).

### E2E

```bash
cd e2e
npm install
npx playwright install --with-deps chromium
npm test           # auto-starts backend :3000 + Vite :5173, workers=2
```

---

## 2. Docker build / run

The multi-stage `Dockerfile` (based on `node:20-slim`) builds the frontend, installs backend
production deps, and produces a minimal non-root runtime image that serves the built SPA **and**
the API from one port (default `3000`).

```bash
docker build -t devops-evaluacion:local .
docker run --rm -p 3000:3000 \
  -e SESSION_SECRET=change_me_to_a_long_random_string \
  -v devops_data:/data \
  devops-evaluacion:local
```

- The app listens on `PORT` (default `3000` in the image; the bare backend defaults to `3001`).
- SQLite + sessions persist in `/data` (`DB_PATH=/data/app.db`).
- Runs as the non-root `node` user; `NODE_ENV=production`.
- `COOKIE_SECURE` defaults to `false` so `connect.sid` session cookies are preserved over plain HTTP
  on EC2; set `COOKIE_SECURE=true` when serving HTTPS (directly or behind a TLS proxy).
- `/health` returns `200` (or `503` if the DB is unavailable) and is used by the healthcheck.

---

## 3. Docker Compose

```bash
cp .env.example .env
# edit .env: set SESSION_SECRET, FRONTEND_URL, OpenObserve endpoints, IMAGE_NAME
docker compose up -d --build
docker compose ps
curl -fsS http://localhost:3000/health
```

Highlights (see `docker-compose.yml`):

- `mem_limit: 256m` + `memswap_limit: 512m`, `cpus: 1.0`, `NODE_OPTIONS=--max-old-space-size=128`.
- Persistent named volume `app_data` mounted at `/data`. The image declares `/data` owned by the
  non-root `node` user (uid 1000), so named volumes inherit that ownership with no host chown.
  If you switch to a bind mount (`./data:/data`), run `sudo chown -R 1000:1000 ./data` first.
- `HOST_PORT` maps the external host port; `PORT` is the port inside the container
  (see `.env.example`).
- `COOKIE_SECURE` defaults to `false` for HTTP sessions on EC2; set `true` only behind TLS.
- Healthcheck via `node` (no curl/wget in `node:20-slim`) hitting `/health`.
- `restart: unless-stopped`.
- `SESSION_SECRET` is required (compose fails fast if missing) — set it in `.env`.

---

## 4. EC2 deployment (Free Tier `t3.micro`)

One-time host setup (the CI deploy assumes Docker + Docker Compose are installed):

```bash
# 1. Linux swap (prevents OOM / 503 MemoryTableOverflowError)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 2. Install Docker Engine + Compose plugin (official apt/rpm repo)
# 3. Create the deploy directory and env file
mkdir -p ~/devops-evaluacion
cp .env.example ~/devops-evaluacion/.env
# edit ~/devops-evaluacion/.env : IMAGE_NAME, SESSION_SECRET, FRONTEND_URL, OpenObserve endpoints
cp docker-compose.yml ~/devops-evaluacion/
```

The CI `deploy` job SSHs into the host, `docker login`, `docker compose pull`, `docker compose up -d`,
then polls `http://localhost:PORT/health` (up to 60s) and fails if it never becomes healthy.

> Optional: run `ec2_monitor.py` (reads `/proc/stat`, `/proc/meminfo`, `/proc/net/dev`) via
> `nohup` every 10s to push `ec2_metrics` into OpenObserve.

---

## 5. CI/CD pipeline & OpenObserve reporting

Workflow: `.github/workflows/ci-cd.yml`.

Trigger: `push` to `main`, `pull_request` to `main`, or manual dispatch.

```
test ──▶ build-and-push ──▶ deploy
```

1. **test** — prints a numbered Test Roadmap, installs backend + frontend + e2e deps, runs
   Jest (`--json --outputFile=jest-report.json`) and Playwright (`--reporter=json`, `workers=2`),
   then reports a `test_result` event to OpenObserve (`if: always()`).
2. **build-and-push** (`needs: test`, only on push to `main`) — builds and pushes
   `<user>/devops-evaluacion:latest` and `:<sha>` to Docker Hub.
3. **deploy** (`needs: build-and-push`, only on push to `main`) — SSH to EC2, pull + `up -d`,
   verify `/health`, then report a `deploy_result` event (`if: always()`).

**Deploy is blocked** if any test fails (or the image push fails), because `deploy` depends on
`build-and-push` which depends on `test`.

Events are POSTed to `$OPENOBSERVE_URL/api/default/cicd_pipeline/_json` (stream `cicd_pipeline`)
with `event_type`, `status`, `commit`, `branch`, `actor`, `timestamp`, and a `summary`
(test counts for `test_result`, deploy note for `deploy_result`). If `OPENOBSERVE_AUTH` is set, the
script sends `Authorization: Basic ...` (accepts `Basic <base64>` or raw base64). Reporting uses
`curl -s -o /dev/null -w "%{http_code}"` so it never fails the job.

### Required GitHub Actions secrets

| Secret | Purpose |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub login (build & push) |
| `DOCKERHUB_TOKEN` | Docker Hub access token (login) |
| `EC2_HOST` | EC2 public DNS / IP |
| `EC2_USER` | SSH user (e.g. `ubuntu`) |
| `EC2_SSH_KEY` | Private SSH key for the EC2 user |
| `OPENOBSERVE_URL` | OpenObserve base host URL, e.g. `http://<ec2-host>:5080` (no `/api/default`; the script appends it) |
| `OPENOBSERVE_AUTH` | Optional `Authorization` value — `Basic <base64>` or a raw base64 string (auto-prefixed with `Basic `) |

Never commit `.env`, `.pem` keys, or real credentials — only `.env.example` is versioned.

---

## 6. Observability (OpenObserve)

OpenObserve handles logs, metrics, traces, dashboards, and webhook alerts (no Grafana/Prometheus).

- Backend structured logs include `rt_ms`, `endpoint`, `type`, `statusCode`, `timestamp`.
- OpenTelemetry SDK exports traces/metrics/logs via OTLP/HTTP (see `OTEL_*` vars).
- CI/CD events go to the `cicd_pipeline` stream; app logs to the OTLP logs stream.
