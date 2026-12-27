# Education Management System — SENG 321 (Team 23)
## Modular Student Information System (OBS) · API-First · Modular Monolith

![Status](https://img.shields.io/badge/sprint-4-blue) ![License](https://img.shields.io/badge/license-MIT-green)

**Repository:** https://github.com/K1llly/SENG-321-PROJECT · **Releases:** [sprint-1](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-1) · [sprint-2](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-2) · [sprint-3](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-3) · [v0.1.0-mvp](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/v0.1.0-mvp)

---

## Sprint 4 — Final Product

Sprint 4 completes the product: hybrid scheduling, mock exams, the remaining role-aware screens, one-command Docker, automated integration and E2E tests, and SonarQube static analysis.

### Live system
| Part | URL |
| :--- | :--- |
| Web app (React) | **https://team23ems.vercel.app** |
| API (Express) | **https://ems-api-beryl.vercel.app** (`/health`, `/api-docs`) |

Demo accounts (password `Password123!`): `manager_gokay`, `teacher_ahmet`, `student_ali`.

### New in Sprint 4
- **US-05 Hybrid scheduling:** teacher weekly availability, manual pinning (`isPinned`), conflict-free **Auto-Fill**, unplaced reporting (`INSUFFICIENT_TEACHER_AVAILABILITY`), publish → read-only timetable for teachers and students; planner and availability screens.
- **US-07 Mock exams:** reusable templates (sections, question counts, `wrongPenaltyRatio`), sessions, result entry, automatic blank/net calculation, impact lock in K-12 (`affectsFinalGrade` false), separated student report; manager/teacher/student screens.
- **One-command Docker:** `docker compose up --build` starts PostgreSQL + API + React/Nginx web with migrations and seed (`docs/Sprint-4/Docker_Run_Guide.md`).
- **Tests:** 285 unit/route tests with **87.47 % line coverage**; **317 tests** in the integration job, **32 of them against a real PostgreSQL 16**; **87 Playwright E2E tests**.
- **SonarQube:** CI job with a temporary SonarQube server — **Quality Gate passed**, Security/Reliability/Maintainability **A**.
- **Sprint 4 evidence:** [`docs/Sprint-4/`](docs/Sprint-4) — [Acceptance evidence](docs/Sprint-4/Acceptance_Evidence.md) · [Scheduling](docs/Sprint-4/Scheduling.md) · [Mock exam UI](docs/Sprint-4/Mock_Exams_UI.md) · [Docker guide](docs/Sprint-4/Docker_Run_Guide.md) · [Integration report](docs/Sprint-4/Integration_Test_Report.md) · [E2E report](docs/Sprint-4/E2E_Test_Report.md) · [SonarQube report](docs/Sprint-4/SonarQube_Report.md) · [Technical debt](docs/Sprint-4/Technical_Debt_Report.md)

---

## Sprint 3 — Working MVP (API)

Sprint 3 delivers the first working version of the product: an API-first MVP built with **TypeScript + Express + Prisma + PostgreSQL** and tested with **Vitest**. The full contract lives in [`api/seng321-project.yaml`](api/seng321-project.yaml) and the architect decisions are recorded in [`docs/Sprint-3/Implementation_Notes.md`](docs/Sprint-3/Implementation_Notes.md).

### MVP modules and status
- **Classes & capacity (US-02) — implemented:** classes with a maximum capacity, courses, teacher assignment and student enrollment with an atomic capacity check (`409` when full).
- **Grading & report card (US-03, US-04) — implemented:** teacher-owned exam weights that must sum to `100`, grade entry in `0..100`, weighted averages with a make-up override and per-course report cards (`PROVISIONAL` / `PASSED` / `FAILED`).
- **Auth & RBAC (US-01) — implemented:** `POST /auth/login` returns a signed JWT, `GET /auth/me` returns the current user, and `GET/POST /users` is manager-only (`403` for other roles).
- **Attendance (FR-ATT) — implemented:** teachers record `PRESENT` / `ABSENT` / `LATE` / `EXCUSED` per class and date (re-submitting a date updates it); students see their own history plus unexcused/excused totals, scoped by role.
- **Setup wizard core (US-06) — implemented:** `GET /setup/preset` exposes the active institution preset (type, term, passing score, absence threshold) and managers can list the templates and update the preset through `GET /setup/presets` and `PUT /setup/preset`.
- **Scheduling preparation (US-05) — data model only:** `TeacherAvailability` and `ScheduleSlot` tables (the scheduling engine is a final-sprint item).

All routers are mounted: `/auth`, `/users`, `/classes`, `/courses`, `/students`, `/setup` and the attendance routes under `/classes/:classId/attendance` and `/students/:studentId/attendance`.

### One-command Docker Compose (recommended)

Start **PostgreSQL + API + Web app** together with a single command (migrations run automatically; demo users are seeded idempotently when `RUN_SEED=true`):

```bash
cp .env.example .env            # Windows: copy .env.example .env
docker compose up --build
```

| Service | URL |
| :--- | :--- |
| Web app (React + Nginx) | http://localhost:8080 |
| API health check | http://localhost:3000/health |
| Swagger UI (API docs) | http://localhost:3000/api-docs *(also proxied at http://localhost:8080/api-docs)* |

To reset the database and verify a clean start:

```bash
docker compose down -v
docker compose up --build
```

See [`docs/Sprint-4/Docker_Run_Guide.md`](docs/Sprint-4/Docker_Run_Guide.md) for environment variables, seeding options and troubleshooting.

### Run locally (without Docker for API/Web)
```bash
# 1) copy the environment template and fill DATABASE_URL / JWT_SECRET
cp .env.example .env            # Windows: copy .env.example .env

# 2) start PostgreSQL (Docker) and prepare the database
docker compose up -d db         # PostgreSQL 16 on localhost:5432
npm install
npx prisma migrate deploy       # apply the schema

# 3) start the API
npm run dev                     # http://localhost:3000 (GET /health)
```

### Web app (React)

```bash
cd web
npm install
npm run dev                     # http://localhost:5173 (Vite proxies /api to :3000)
```

Screens: manager dashboard/classes/users/setup, teacher classes/weights/grades/attendance,
student report card/attendance. Demo accounts (password `Password123!`): `manager_gokay`,
`teacher_ahmet`, `student_ali`. See [`web/README.md`](web/README.md).

Interactive API documentation (Swagger UI) is served at **http://localhost:3000/api-docs** and is generated from [`api/seng321-project.yaml`](api/seng321-project.yaml); the raw contract is served at `/api-docs/openapi.json` (the YAML source at `/api-docs/openapi.yaml` locally), so the login and every other endpoint can be tried from the browser.

### Deployment

**Live demo:** web https://team23ems.vercel.app · API https://ems-api-beryl.vercel.app

The MVP is deployed on Vercel: a static React project (`web/`) and the Express API as a
Vercel Function, backed by a Neon PostgreSQL database. See
[`docs/Sprint-3/Deployment.md`](docs/Sprint-3/Deployment.md) for the steps and environment
variables.

### Test
```bash
npm run lint
npm run typecheck
npm test                        # unit + route tests (integration tests are skipped without a database)
npm run test:coverage

# Integration tests use a dedicated test database (never the dev database).
# The database name must contain "test" (e.g. ems_test).
# 1) create the test database and apply migrations to it:
#    Windows (PowerShell):
#      $env:DATABASE_URL="postgresql://ems:ems@localhost:5432/ems_test?schema=public"; npx prisma migrate deploy
#      $env:RUN_INTEGRATION="1"; npm test
#    macOS/Linux:
#      DATABASE_URL="postgresql://ems:ems@localhost:5432/ems_test?schema=public" npx prisma migrate deploy
#      RUN_INTEGRATION=1 npm test

# E2E tests (Playwright) start the API and the web app themselves. They only need
# the database from docker compose and use their own database on it (ems_e2e).
npm --prefix web ci
npx playwright install chromium
npm run test:e2e
npx playwright show-report      # open the HTML report
```

### Scripts
| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Start the API with hot reload (`tsx watch`) |
| `npm run build` / `npm start` | Compile to `dist/` and run the compiled server |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript checks |
| `npm test` / `npm run test:coverage` | Vitest (unit, route, integration) and coverage |
| `npm run test:e2e` | Playwright E2E tests of the web app and the API |
| `npm run prisma:migrate` / `npm run prisma:validate` | Prisma migrations and schema validation |

---

## Sprint 2 Deliverables (Requirements, UI/UX & Architecture)

Sprint 2 is a specification sprint — no product code is delivered in it.

| # | Deliverable | Document | Owner |
| :--- | :--- | :--- | :--- |
| 1 | Software Requirements Specification (SRS) + refined backlog (US-01 … US-07) | [HTML](<docs/Sprint-2/srs/SRS (Software Requirements Specification).html>) · [PDF](<docs/Sprint-2/srs/Software Requirements Specification (SRS).pdf>) | Alperen Gökay Göktaş |
| 2 | Non-Functional Requirements | [NFR_Specification.md](docs/Sprint-2/NFR_Specification.md) | Reyhan Çetin |
| 2 | Quality Measures & Verification Plan | [Quality_Measures_Specification.md](docs/Sprint-2/Quality_Measures_Specification.md) | Serhat Eroğlu |
| 3 | UI/UX prototypes + user-flow diagrams (Figma) | [UI_UX_Prototypes.md](docs/Sprint-2/UI-UX/UI_UX_Prototypes.md) | Muhammed Ökmen |
| 4 | Software architecture — C4 models, UML, ADRs | [Architecture.md](docs/Sprint-2/architecture/Architecture.md) | Berkay Kervan |
| — | API contract (OpenAPI 3.1) | [api/seng321-project.yaml](api/seng321-project.yaml) | Muhammed Ökmen / Berkay Kervan |

Requirement IDs, traceability (`US-01` … `US-07` → `FR-*`), the scope phasing (MVP vs final) and the institution-type menu matrix live in the SRS.

---

## Sprint 1 Deliverables (Project Foundation)

### Team Members and Roles (RACI Matrix)

| Name Surname | Student ID | Corporate Email | Role | Sprint 1 Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| Alperen Gökay Göktaş | 220201040 | s220201040@ankarabilim.edu.tr | Product Owner | Project vision, Backlog (A), Acceptance criteria (A) |
| Yağmur Deniz Biçer | 230201051 | s230201051@ankarabilim.edu.tr | Scrum Master | Process management, Repo rules (A) |
| Berkay Kervan | 230204007 | s230204007@ankarabilim.edu.tr | Lead Software Architect | Architecture design, OpenAPI contract (A) |
| Serhat Eroğlu | 260201311 | s260201311@ankarabilim.edu.tr | QA & Test Automation | Sprint 1 evidence verification (A) |
| Reyhan Çetin | 230201056 | s230201056@ankarabilim.edu.tr | DevOps & CI/CD Engineer | DevOps infrastructure (R) |
| Muhammed Ökmen | 260204316 | s260204316@ankarabilim.edu.tr | Implementation Engineer | Repo setup, OpenAPI writing (R) |

*(R: Responsible, A: Accountable, C: Consulted, I: Informed)*

---

### 1. Project Proposal

**Problem Definition:**
In educational institutions (language courses, tutoring centers), classroom capacities, teacher schedules, and students' pass/fail statuses based on various exam types (midterm/final/makeup) are often kept in disconnected Excel files. This leads to double-booking and data integrity errors during end-of-term report card generation.

**Intended Outcome:**
An API-first education management system where managers can assign classes, teachers can enter attendance and grades, and the system can automatically calculate report cards based on configured exam weights (e.g., 40% midterm, 60% final).

**First Release Scope:**
*   **Included:** Classroom/capacity management, teacher assignments, local authentication, student registration, attendance tracking, flexible exam type configuration, grade weighting, and digital report card generation.
*   **Excluded:** Accounting/payment tracking, SMS/WhatsApp parent notifications, and online video class infrastructure.

**Assumptions and Risks:**
*   *Assumption:* The system will handle secure authentication via username/password on its own database without needing an external Identity Provider (SSO).
*   *Risk:* Concurrent registration requests might lead to capacity conflicts. This will be isolated and managed through integration testing (QA).

**License:**
*   MIT License

---

### 2. System Vision and Boundaries

**System Vision:**
The Education Management System automates assignment processes to provide reliable reservation rules for administrative staff, allows teachers to centrally monitor grade data, and enables students to view their weighted report cards. The initial release is designed as API-first.

**System Boundary:**
*   **Inside the Boundary:** Capacity catalog, student assignment lifecycle, local authentication, exam configurations, pass/fail algorithms, and report card generation.
*   **Outside the Boundary:** Physical classroom maintenance operations, financial/billing processes.

**System Interactions:**
*   **Manager:** Creates classes, defines capacities and exam weights.
*   **Teacher:** Enters grades and attendance strictly for assigned classes.
*   **Student/System:** Authenticates and retrieves weighted averages.

---

### 3. Git-Flow & Repository Rules

**Repository URL:** https://github.com/K1llly/SENG-321-PROJECT

**Branching Strategy:**
*   `main`: Stable release tags intended for production or evaluation.
*   `develop`: Integration branch for stable development code during the sprint.
*   `feature/<issue-id>-<name>`: Short-lived branches created to resolve specific issues.

**Rules:**
1. Direct pushes to `main` and `develop` branches are restricted (Protected branches).
2. Every code change must be linked to an existing Issue and submitted via a Pull Request (PR).
3. PRs require at least 1 peer review approval before being merged into the target branch.
---

### 4. Initial Product Backlog

| ID | User Story | Acceptance Criteria | Effort (SP) | Issue |
| :--- | :--- | :--- | :---: | :--- |
| US-01 | As a user, I want to log in with my username and password to access the system. | Successful login generates a role-based token; invalid credentials return a 401 error. | 3 | [#9](https://github.com/K1llly/SENG-321-PROJECT/issues/9) |
| US-02 | As a manager, I want to create a class and define its maximum capacity. | Capacity cannot be negative and must be saved to the DB. | 5 | [#2](https://github.com/K1llly/SENG-321-PROJECT/issues/2) |
| US-03 | As a teacher, I want to enter exam types and grades for students in my assigned classes. | Grades must be between 0-100; unauthorized access must be blocked. | 8 | [#3](https://github.com/K1llly/SENG-321-PROJECT/issues/3) |
| US-04 | As the system, I want to calculate the weighted grade average and determine the pass/fail status. | Weights (midterm/final) are summed up; below-threshold scores yield a "fail" status. | 8 | [#4](https://github.com/K1llly/SENG-321-PROJECT/issues/4) |

Sprint 2 adds **US-05** (hybrid auto-scheduling, [#21](https://github.com/K1llly/SENG-321-PROJECT/issues/21)), **US-06** (setup wizard, [#22](https://github.com/K1llly/SENG-321-PROJECT/issues/22)) and **US-07** (mock exams, [#23](https://github.com/K1llly/SENG-321-PROJECT/issues/23)); their full user stories and acceptance criteria are in [SRS §4](<docs/Sprint-2/srs/SRS (Software Requirements Specification).html>).

---

### 5. Repository Structure

```
.
├── api/                  # OpenAPI 3.1 contract (API-first design)
├── e2e/                  # Playwright E2E tests
├── docs/
│   ├── Sprint-2/         # SRS, NFR, quality measures, UI/UX, architecture
│   ├── Sprint-3/         # Sprint 3 implementation notes
│   ├── Sprint-4/         # Final product: acceptance, tests, SonarQube, Docker
│   └── Sprint_1_Project_Foundation_Team23.pdf
├── prisma/               # Prisma schema and migrations
├── src/                  # Express API (config, lib, middleware, modules, types)
├── tests/                # Unit, route and integration tests
├── package.json          # Scripts and dependencies
├── tsconfig.json         # TypeScript configuration
├── CONTRIBUTIONS.md      # Per-member contribution log
├── LICENSE               # MIT License
└── README.md
```

### 6. Sprint Documents

* **Sprint 1 – Project Foundation:** [docs/Sprint_1_Project_Foundation_Team23.pdf](docs/Sprint_1_Project_Foundation_Team23.pdf)
* **Sprint 2 – Requirements, UI/UX & Architecture:** see the [deliverables table](#sprint-2-deliverables-requirements-uiux--architecture) above (SRS, NFR, quality measures, Figma prototypes, C4/UML architecture).
* **Sprint 3 – Working MVP:** implementation notes, run instructions and API contract — [`docs/Sprint-3/Implementation_Notes.md`](docs/Sprint-3/Implementation_Notes.md) · [`api/seng321-project.yaml`](api/seng321-project.yaml).
* **Sprint 4 – Final Product:** [acceptance evidence](docs/Sprint-4/Acceptance_Evidence.md), [scheduling](docs/Sprint-4/Scheduling.md), [mock exams](docs/Sprint-4/Mock_Exams_UI.md), [Docker guide](docs/Sprint-4/Docker_Run_Guide.md), [integration](docs/Sprint-4/Integration_Test_Report.md) / [E2E](docs/Sprint-4/E2E_Test_Report.md) reports, [SonarQube](docs/Sprint-4/SonarQube_Report.md) and [technical debt](docs/Sprint-4/Technical_Debt_Report.md).

### License

This project is licensed under the [MIT License](LICENSE).
