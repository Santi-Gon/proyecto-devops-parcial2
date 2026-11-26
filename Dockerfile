# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: build the React/Vite frontend into static assets (frontend/dist)
# ---------------------------------------------------------------------------
FROM node:20-slim AS frontend-build
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ---------------------------------------------------------------------------
# Stage 2: install backend production dependencies only
# ---------------------------------------------------------------------------
FROM node:20-slim AS backend-deps
WORKDIR /app/backend

# better-sqlite3 ships prebuilt binaries for Node 20 (linux/amd64 glibc).
# If your target platform lacks a prebuild, add build-essential + python3 here.
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# ---------------------------------------------------------------------------
# Stage 3: runtime image (non-root, minimal)
# ---------------------------------------------------------------------------
FROM node:20-slim AS runtime

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/app.db

# Non-root user + writable persistent data directory.
RUN mkdir -p /data && chown node:node /data
USER node

WORKDIR /app
ENV HOME=/home/node

COPY --chown=node:node --from=backend-deps /app/backend/node_modules ./backend/node_modules
COPY --chown=node:node backend/package.json ./backend/package.json
COPY --chown=node:node backend/src ./backend/src
COPY --chown=node:node --from=frontend-build /app/frontend/dist ./frontend/dist

# Persistent SQLite database + sessions.
VOLUME ["/data"]

# The backend app defaults to 3001; production images run on 3000 (PORT env)
# to match the frontend dev proxy and the documented examples.
EXPOSE 3000

WORKDIR /app/backend
CMD ["node", "src/serveStatic.js"]
