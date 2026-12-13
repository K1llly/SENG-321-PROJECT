# Web app — Education Management System (Team 23)

React + TypeScript SPA for the Sprint 3 MVP. It talks to the existing Express API
through the Vite dev proxy (`/api` → `http://localhost:3000`), so no CORS setup is
needed and no API change is required.

## Screens

| Role | Screens |
| :--- | :--- |
| **Manager** | Classes & capacity, class detail (courses, teacher assignment, enrollment), institution setup, users |
| **Teacher** | My classes, course detail (exam weights, grade entry, attendance) |
| **Student** | Report card, attendance |

## Run

```bash
# 1) API + database (from the repository root)
docker compose up -d db
npm install && npx prisma migrate deploy && npx prisma db seed
npm run dev                      # http://localhost:3000

# 2) SPA
cd web
npm install
npm run dev                      # http://localhost:5173
```

Demo accounts (password `Password123!`): `manager_gokay`, `teacher_ahmet`, `student_ali`.

## Build

```bash
npm run build                    # tsc --noEmit + vite build → dist/
npm run preview                  # serve the production build
```

## Structure

```
src/
├── api.ts        # fetch wrapper: Bearer token, problem+json errors
├── auth.tsx      # login/logout, session in localStorage
├── ui.tsx        # shell, cards, buttons, badges, form fields
├── types.ts      # API types mirrored from api/seng321-project.yaml
└── pages/        # Login, Manager, Teacher, Student
```
