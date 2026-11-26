# Project Guidelines — DevOps CI/CD & Observability (Login + CRUD Users)

## Cost & Infrastructure Constraints (Strict)
- Everything MUST stay within free / zero-cost tiers (AWS Free Tier `t3.micro` instance, Docker Hub free tier, GitHub Actions free minutes, self-hosted OpenObserve in Docker).
- Configure Linux swap and strict Docker container memory limits on EC2 so OpenObserve, Node.js/SQLite, and Playwright/CI workloads never trigger OOM or `503 MemoryTableOverflowError`.
- Run `ec2_monitor.py` directly on the EC2 host via `nohup` every 10 seconds reading `/proc/stat`, `/proc/meminfo`, `/proc/net/dev`, and thermal zone/estimation, sending metrics to OpenObserve (`ec2_metrics`).
- Run application and observability containers in Docker using `-slim` base images (e.g., `node:20-slim`) and OpenObserve (`public.ecr.aws/zinclabs/openobserve:latest`). Grafana and Prometheus are NOT used; OpenObserve handles logs, metrics, traces, dashboards, and webhook alerts.

## Functional Scope (Strict)
Build ONLY a minimal, production-grade full-stack application with:
1. **Login**: Email + password authentication with industry-standard UX/UI:
   - Password visibility toggle (eye / eye-off icon).
   - Real-time password & email validation feedback.
   - Password rules: minimum 8 characters, at least 1 uppercase, 1 lowercase, and 1 number.
   - Clear error/loading states and explicit HTTP `statusCode` responses from the backend.
2. **CRUD Users**:
   - Fields: `id`, `name`, `email`, `role`, `status`, `passwordHash`, `createdAt`, `updatedAt`.
   - **Soft Delete (Baja lógica)**: Deleting/deactivating a user sets `status = 'INACTIVE'` (never hard-deletes the row) while allowing viewing/updating status cleanly.
3. **UI/UX Aesthetic**:
   - Minimalist **iPhone Liquid Glass** aesthetic (translucent frosted cards, subtle borders, soft ambient gradient background, smooth micro-interactions, responsive layout).

## Logging & Observability Standards
- Backend returns explicit HTTP `statusCode` values on all endpoints.
- Structured JSON application logs exported to OpenObserve include: `rt_ms`, `endpoint`, `type`, `statusCode`, and `timestamp` (plus contextual fields like `method` or `error` when applicable).
- OpenTelemetry SDK for Node.js exports traces, metrics, and logs via OTLP/HTTP to OpenObserve.
- CI/CD pipeline prints a clear **Test Roadmap** before/during test execution, reports test and deploy events (`cicd_pipeline` stream) to OpenObserve via HTTP/JSON, and blocks EC2 SSH deployment whenever any test fails.

## Multi-Agent Roles & Strict Boundaries
- **architect**: Designs architecture, schemas, test roadmap, CI/CD flow, and execution steps. **NEVER** creates/edits files or runs bash.
- **coder**: **SOLE** agent authorized to write/modify backend, SQLite layer, React frontend, and `Dockerfile` (`-slim`).
- **qa**: Creates and runs Jest/Supertest and Playwright tests (using workers) and validates CI/CD gate blocking vs. passing deploy.
- **devops-obs**: Configures GitHub Actions workflow with test roadmap, EC2 SSH/Docker deploy with memory limits, `ec2_monitor.py` setup, OpenObserve dashboards, and webhook alerts.

## Security & Repo Hygiene
- Never commit `.env`, `.pem` keys, or real passwords. Provide `.env.example`.