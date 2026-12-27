# Web — Sprint 3 MVP (React)

React 18 + Vite + TypeScript + Tailwind single-page app for the Education Management System MVP.
It is styled after the Sprint 2 Figma prototype and speaks to the Sprint 3 API.

## Develop

1. Start the API from the repository root (`npm run dev`, http://localhost:3000).
2. Then:

```bash
cd web
npm install
npm run dev        # http://localhost:5173 (proxies /api to http://localhost:3000)
```

## Build

```bash
cd web
npm ci
npm run build      # type-checks (tsc) and writes web/dist
```

## Demo accounts

Created by the API seed (`npx prisma db seed`); password `Password123!`:
`manager_gokay`, `teacher_ahmet`, `student_ali`.

## Scope

Working screens against the Sprint 3 API:

- **Login** (JWT) and role-based shell.
- **Manager:** dashboard, classes & capacity, class detail (courses/teacher assignment/enrollment), users (search, create, reset password, activate/deactivate, delete), institution setup, timetable planner, mock exam templates/sessions/results, grades & report analysis, grade weight overview, attendance risk & council cases, and report/transcript center.
- **Teacher:** my classes, course detail (exam weights, grade entry, attendance), availability grid, published timetable and mock exam result entry.
- **Student:** report card (provisional/final), attendance summary, published timetable and mock exam results/net scores.

Every sidebar entry maps to a working screen; unclickable placeholder items have been removed.

Set `VITE_API_URL` to point at a different API origin (defaults to `/api`).
