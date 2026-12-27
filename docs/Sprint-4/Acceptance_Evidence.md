# Sprint 4 — Final Acceptance Evidence

**Course:** SENG 321 · **Team:** 23 · **Sprint:** 4 (Final Product)
**Date:** 27 December 2026 · **Commit under test:** `64b69ea` (`main`, after #88)
**Owner of the check:** Alperen Gökay Göktaş (Product Owner) — issue #75 / Jira `SCRUM-48`

---

## 1. Environment

| Item | Value |
| :--- | :--- |
| Live API | https://ems-api-beryl.vercel.app (`/health` → `{"status":"ok"}`) |
| Live web | https://team23ems.vercel.app (React SPA, `VITE_API_URL` → live API) |
| Database | Neon Postgres `ems-db`, **reset** (`prisma migrate reset`) and **seeded** on 27 Dec before the run |
| Seed | 3 demo users (`manager_gokay`, `teacher_ahmet`, `student_ali`), password `Password123!` |
| Tested scope | US-01 … US-07 and the attendance rules through the deployed API, followed by the UI/demo check |

The run below was executed against the **production deployment**, not a local server.

## 2. Core modules — 20/20 passed

```
PASS  US-01 login for manager/teacher/student (JWT)
PASS  US-01 wrong password -> 401
PASS  US-01 student cannot list users -> 403
PASS  US-01 GET /auth/me returns the current user
PASS  US-06 manager sets the institution preset | HIGH_SCHOOL
PASS  US-06 teacher cannot change the preset -> 403
PASS  US-06 every role can read the active preset
PASS  US-02 class created | capacity=2
PASS  US-02 capacity 0 rejected -> 400
PASS  US-02 course created
PASS  US-02 teacher assigned to the course
PASS  US-02 student enrolled
PASS  US-02 duplicate enrollment rejected -> 409
PASS  US-03 teacher sets 40/60 exam weights (sum 100)
PASS  US-03 weights not summing to 100 rejected -> 422
PASS  US-03 score 105 rejected -> 400
PASS  US-04 weighted average = 68.0 (80*0.4 + 60*0.6)
PASS  US-04 make-up 90 overrides the final -> 86.0 PASSED
PASS  FR-ATT student cannot record attendance -> 403
PASS  FR-ATT attendance recorded, re-submit updates instead of duplicating
```

## 3. Sprint 4 modules — 13/13 passed (6 scheduling + 7 mock exams)

### US-05 Hybrid scheduling

```
PASS  US-05 teacher saves weekly availability
PASS  US-05 manager cannot write teacher availability -> 403
PASS  US-05 manager reads the schedule grid
PASS  US-05 auto-fill runs for the course (placedCount: 1)
PASS  US-05 student cannot run auto-fill -> 403
PASS  US-05 published schedule is visible to the student
```

### US-07 Mock exams

```
PASS  US-07 manager creates a mock exam template (wrongPenaltyRatio 4, 20 questions)
PASS  US-07 invalid wrongPenaltyRatio rejected -> 400
PASS  US-07 manager launches a session from the template
PASS  US-07 teacher cannot create a session -> 403
PASS  US-07 teacher enters results (15 correct, 4 wrong)
PASS  US-07 correct + wrong > questionCount rejected -> 400
PASS  US-07 student sees the result: blank 1, net 14 (15 - 4/4)
```

The net calculation matches FR-MOCK-04: `blank = 20 - (15 + 4) = 1`, `net = 15 - 4/4 = 14`.

## 4. Live web (UI) check

- https://team23ems.vercel.app returns `200`; deep links (`/login`, `/dashboard/report-card`) resolve through the SPA rewrite.
- The deployed bundle contains the Sprint 4 screens: **Timetable** (manager planner, teacher availability), **Mock Exams** (manager templates/sessions, teacher results, student results), plus the Sprint 3 dashboard, classes, users, setup, grading and attendance views.
- Student report card for the acceptance fixture shows **86.00 · PASSED** after the make-up override.
- The automated browser suite covers the same flows: **87/87 Playwright E2E tests** (`docs/Sprint-4/E2E_Test_Report.md`), including mock exam screens and scheduling.

## 5. Docker (one-command) check

- `docker compose up --build` builds **PostgreSQL 16 + API + React/Nginx web** and runs migrations plus an idempotent seed (`docs/Sprint-4/Docker_Run_Guide.md`).
- Verified independently by the reviewer (Serhat Eroğlu) on a clean copy of `64b69ea`: **all three containers became healthy**, migrations and the seed ran, the web app, `/health` and `/api-docs` returned `200`, and all three demo users could sign in. No CI job runs Docker Compose, so this manual clean-copy run is the Docker evidence.

## 6. Automated suites (for reference)

| Suite | Result | Evidence |
| :--- | :--- | :--- |
| Unit / route | **285 tests passed**, 87.47 % lines / 77.15 % branches | `coverage/` artifact, CI `ci` job |
| Integration job (real PostgreSQL) | **317 tests** in total, **32 of them against a real PostgreSQL 16** | `docs/Sprint-4/Integration_Test_Report.md`, CI `integration` job |
| E2E (Playwright) | **87/87** | `docs/Sprint-4/E2E_Test_Report.md`, CI `e2e` job |
| SonarQube Quality Gate | **PASSED** (Security/Reliability/Maintainability A) | `docs/Sprint-4/SonarQube_Report.md`, CI `sonarqube` job |

## 7. Reproduce

```bash
# API (replace with the deployment URL)
curl -s https://ems-api-beryl.vercel.app/health
# login → token, then repeat the calls in sections 2–3 with the demo accounts
```

The demo state left on the live environment after this run:
preset `HIGH_SCHOOL` (term 2026-2027 Güz, passing 70, absence limit 10), class `9-A` (capacity 2), course `Matematik`, teacher `teacher_ahmet`, student `student_ali` enrolled,
weights 40/60, grades 80/60 + make-up 90 → 86 PASSED, one `PRESENT` attendance row,
teacher availability (3 slots), a published schedule with one placed lesson,
mock template `Deneme 1`, session `Tyt Deneme 1` and a student result (net 14).
