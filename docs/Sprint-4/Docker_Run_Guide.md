# Docker & Docker Compose Run Guide

Issue: [#70](https://github.com/K1llly/SENG-321-PROJECT/issues/70) (S4-06).

This guide explains how to start the entire Education Management System stack (**PostgreSQL 16 + Express API + React/Nginx web app**) with one command.

## 1. Prerequisites

- Docker Desktop (or Docker Engine + Docker Compose v2)
- No local Node.js installation is required to run the stack.

## 2. One-Command Quick Start

From a clean clone of the repository:

```bash
cp .env.example .env            # Windows PowerShell: Copy-Item .env.example .env
docker compose up --build
```

What happens automatically:

1. **`db`** (`postgres:16-alpine`) starts and creates the database defined by `POSTGRES_DB` (`ems`), persisting data in the `pgdata` volume.
2. **`api`** (built from root [`Dockerfile`](../../Dockerfile)) waits until `db` is healthy, runs `npx prisma migrate deploy`, optionally runs the idempotent `npx prisma db seed` (controlled by `RUN_SEED`), and starts Express on port `3000`.
3. **`web`** (built from [`web/Dockerfile`](../../web/Dockerfile)) waits until `api` is healthy, serves the compiled React SPA on port `80` (mapped to `8080`), and proxies `/api/*` and `/api-docs` to `http://api:3000` via [`web/nginx.conf`](../../web/nginx.conf).

Wait until all three services report `healthy`:

```bash
docker compose ps
```

## 3. Service URLs

| Service | URL | Notes |
| :--- | :--- | :--- |
| Web app | `http://localhost:8080` | React SPA served by Nginx; proxies `/api/` to the API container |
| API health | `http://localhost:3000/health` | Returns `{"status":"ok"}` |
| Swagger UI | `http://localhost:3000/api-docs` | Generated from `api/seng321-project.yaml` (also available at `http://localhost:8080/api-docs`) |
| OpenAPI YAML | `http://localhost:3000/api-docs/openapi.yaml` | Raw contract |
| PostgreSQL | `localhost:5432` | Credentials from `.env` (`ems` / `ems` by default) |

### Demo Accounts (when `RUN_SEED=true`)

Re-running the seed is safe and idempotent (`upsert` with `update: {}` leaves existing users untouched).

| Role | Username | Default password (`SEED_PASSWORD`) |
| :--- | :--- | :--- |
| Manager | `manager_gokay` | `Password123!` |
| Teacher | `teacher_ahmet` | `Password123!` |
| Student | `student_ali` | `Password123!` |

## 4. Environment Variables

All variables live in `.env` (copied from [`.env.example`](../../.env.example)):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `POSTGRES_USER` | `ems` | PostgreSQL username |
| `POSTGRES_PASSWORD` | `ems` | PostgreSQL password (required by Compose) |
| `POSTGRES_DB` | `ems` | PostgreSQL database name |
| `DB_PORT` | `5432` | Host port mapped to PostgreSQL |
| `API_PORT` | `3000` | Host port mapped to the API |
| `WEB_PORT` | `8080` | Host port mapped to Nginx / web app |
| `JWT_SECRET` | `change-me-in-production` | JWT signing secret (required by Compose; change outside local dev) |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `BCRYPT_SALT_ROUNDS` | `10` | Password hashing cost |
| `CORS_ORIGINS` | `http://localhost:8080,http://localhost:5173` (in Compose) | Allowed CORS origins |
| `RUN_SEED` | `true` | Set to `false` to skip automatic seeding on startup |
| `SEED_PASSWORD` | `Password123!` | Password for demo users created by `prisma/seed.ts` |

Inside the Compose network, `api` always connects to PostgreSQL at `db:5432`, so `DATABASE_URL` in `.env` continues to point to `localhost:5432` for non-Docker local development.

## 5. Common Operations

Run detached in the background:

```bash
docker compose up --build -d
```

Inspect logs:

```bash
docker compose logs -f api
docker compose logs -f web
```

Start only PostgreSQL (for local `npm run dev` or Playwright E2E):

```bash
docker compose up -d db
```

Stop services (keeping database data):

```bash
docker compose down
```

Full clean reset (removes database volume and re-applies migrations + seed from scratch):

```bash
docker compose down -v
docker compose up --build
```

## 6. Architecture & Files

- [`Dockerfile`](../../Dockerfile) — multi-stage API image (`node:20-alpine` with OpenSSL for Prisma)
- [`docker-entrypoint.sh`](../../docker-entrypoint.sh) — runs `prisma migrate deploy`, optional `prisma db seed`, then `node dist/server.js`
- [`.dockerignore`](../../.dockerignore) — excludes local artifacts and secrets from the API build context
- [`web/Dockerfile`](../../web/Dockerfile) — multi-stage web image (`node:20-alpine` build → `nginx:1.27-alpine` runtime)
- [`web/nginx.conf`](../../web/nginx.conf) — `/api/` and `/api-docs` reverse proxy plus SPA `index.html` fallback
- [`web/.dockerignore`](../../web/.dockerignore) — excludes `node_modules`, `dist`, and `.env` files
- [`docker-compose.yml`](../../docker-compose.yml) — `db`, `api`, and `web` services with healthchecks, `restart: unless-stopped`, and named volume `pgdata`

## 7. Verification

Verified against a clean `.env` copy on Windows with Docker Compose:

1. `docker compose up --build -d` built both images and brought `db`, `api`, and `web` to `healthy`.
2. Verified endpoints:
   - `GET http://localhost:8080` → `200 OK` (React SPA)
   - `GET http://localhost:8080/api/health` → `200 OK` (`{"status":"ok"}`)
   - `GET http://localhost:3000/health` → `200 OK` (`{"status":"ok"}`)
   - `GET http://localhost:3000/api-docs/` → `200 OK` (Swagger UI)
   - `GET http://localhost:8080/api-docs/` → `200 OK` (proxied Swagger UI)
3. Verified migrations applied automatically and idempotent seed ran cleanly.
4. Executed `docker compose down -v` followed by `docker compose up --build -d` and re-verified all services returned `healthy` and all endpoints responded `200 OK`.

## 8. Troubleshooting

- **Port already in use (`5432`, `3000`, or `8080`):** Override `DB_PORT`, `API_PORT`, or `WEB_PORT` in `.env` (for example `DB_PORT=5433`).
- **`set POSTGRES_PASSWORD in .env` / `set JWT_SECRET in .env`:** Make sure you copied `.env.example` to `.env` before running `docker compose up --build`.
- **Re-applying schema changes after switching branches:** Run `docker compose up --build` (the entrypoint executes `prisma migrate deploy` on every start).
