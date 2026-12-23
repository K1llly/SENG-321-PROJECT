# Deployment — Vercel (web) + Vercel (API) + Neon Postgres

**Live system**

| Part | URL |
| :--- | :--- |
| Web app (SPA) | https://team23ems.vercel.app |
| API | https://ems-api-beryl.vercel.app (health: `/health`, docs: `/api-docs`) |
| Database | Neon Postgres (`ems-db`, connected to the `ems-api` project) |

Demo accounts (password `Password123!`): `manager_gokay`, `teacher_ahmet`, `student_ali`.
The stack was verified end to end on 14 Dec 2026: 20/20 API checks passed against the deployed API and the student report card shows **86 · PASSED** after the make-up.

The Sprint 3 MVP is deployed as **two Vercel projects** that share one PostgreSQL database:

| Project | What | Vercel root | Build output |
| :--- | :--- | :--- | :--- |
| `ems-web` | React SPA (`web/`, Vite) | `web` | `dist` (static) |
| `ems-api` | Express API (`src/`, Prisma) as one Vercel Function | repository root (`index.ts`) | serverless function |

The SPA calls the API cross-origin; the API only accepts the live web
origin (set `CORS_ORIGINS` on `ems-api` if the web address changes), and
`web/src/lib/api.ts` reads `VITE_API_URL` at build time.

## 1. Database (Neon)

1. Create a project at https://console.neon.tech (or Vercel → Storage → Postgres).
2. Copy the **pooled** connection string (`...-pooler...`) and keep `?sslmode=require`.

Apply the schema and demo data from a machine that can reach Neon:

```bash
export DATABASE_URL="postgresql://...-pooler.../neondb?sslmode=require"
npx prisma migrate deploy
npx prisma db seed
```

Demo accounts: `manager_gokay`, `teacher_ahmet`, `student_ali` — password `Password123!`.

## 2. API project (`ems-api`)

Vercel detects the Express app from the root `index.ts` (default export) and runs it as a
single Function; `src/server.ts` is only used for local development.

```bash
npx vercel login                 # GitHub account that owns the repo
npx vercel link                  # create/link the project (root directory: .)
npx vercel env add DATABASE_URL production   # Neon pooled URL
npx vercel env add JWT_SECRET production     # random, 32+ chars
npx vercel env add NODE_ENV production       # "production"
npx vercel --prod
```

Notes:

- `prisma generate` runs on install (`postinstall`) and the generator targets
  `rhel-openssl-3.0.x` for the Vercel runtime.
- Swagger UI (`/api-docs`) is optional in the serverless bundle; if
  `api/seng321-project.yaml` is not included, the API still starts and the docs
  endpoint is skipped with a warning.
- Health check: `GET https://<api>.vercel.app/health` → `{"status":"ok"}`.

## 3. Web project (`ems-web`)

```bash
cd web
npx vercel link                  # create/link the project (root directory: web)
echo "https://<api>.vercel.app" | npx vercel env add VITE_API_URL production
npx vercel --prod
```

Vercel auto-detects Vite (`npm run build` → `dist`). The deployed SPA talks to the API
through `VITE_API_URL`.

## 4. Post-deploy checks

```bash
curl -s https://<api>.vercel.app/health
curl -s -X POST https://<api>.vercel.app/auth/login \
  -H 'content-type: application/json' \
  -d '{"username":"manager_gokay","password":"Password123!"}'
```

Open the web URL, sign in as the manager, and follow
[`Demo_Script.md`](Demo_Script.md): class → teacher → enrollment → 40/60 weights →
grades 80/60 → report card 68 → make-up 90 → 86.

## 5. Updating the deployment

```bash
git pull
npx prisma migrate deploy   # against the production DATABASE_URL
npx vercel --prod           # API (root)
cd web && npx vercel --prod # web
```

## 6. Security notes for the demo

- `JWT_SECRET` is a random production secret; demo passwords are intentionally public.
- The database contains only demo data; no personal data is stored.
- Environment variables live in Vercel; no secret is committed to the repository.
