# Sprint 3 — MVP Acceptance Evidence

**Course:** SENG 321 · **Team:** 23 · **Sprint:** 3 (Working MVP)
**Date:** 13 December 2026 · **Commit under test:** `4c4c6a8` (`main`)
**Owner of the check:** Alperen Gökay Göktaş (Product Owner) — issue #40 / Jira `SCRUM-32`

---

## 1. Environment

| Item | Value |
| :--- | :--- |
| Runtime | Node.js (>= 20), TypeScript build (`npm run build`) |
| Database | PostgreSQL 17, empty database created for the run |
| Migrations | `npx prisma migrate deploy` (all three applied, including `20261213000000_attendance_excused`) |
| Seed | `npx prisma db seed` — 3 demo users (`manager_gokay`, `teacher_ahmet`, `student_ali`) |
| API | `node dist/server.js` on port 3100, `JWT_SECRET` set via environment |

## 2. Result

All 20 checks passed against a clean database.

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
PASS  US-04 make-up 90 overrides the final -> 86.0
PASS  FR-ATT student cannot record attendance -> 403
PASS  FR-ATT attendance recorded, re-submit updates instead of duplicating

SMOKE TEST: ALL CHECKS PASSED
```

## 3. What each block proves

| Story | Acceptance criterion (SRS §4) | Evidence |
| :--- | :--- | :--- |
| US-01 | Valid credentials return a JWT with the role | `POST /auth/login` for all three roles |
| US-01 | Invalid credentials → `401`, no token | wrong-password call returns `401` |
| US-01 | Role outside the resource scope → `403` | student calling `GET /users` |
| US-01 | Token carries the identity | `GET /auth/me` returns the manager profile |
| US-06 | Manager selects the institution type and the preset is applied | `PUT /setup/preset` with `HIGH_SCHOOL`, passing score 70, absence limit 10 |
| US-06 | Only the manager can change the preset | teacher `PUT` → `403` |
| US-06 | Every role sees the active preset for menu generation | student `GET /setup/preset` → `HIGH_SCHOOL` |
| US-02 | Class created with capacity | `POST /classes` → `201`, capacity 2 |
| US-02 | Capacity 0 rejected | `POST /classes` → `400` |
| US-02 | Teacher assignment and enrollment | course + teacher + enrollment created; duplicate enrollment → `409` |
| US-03 | Teacher owns the weights and they must sum to 100 | 40/60 accepted, 40-only → `422` |
| US-03 | Score range 0–100 | 105 → `400` |
| US-04 | Weighted average computed from the weights | 80×0.4 + 60×0.6 = **68** |
| US-04 | Make-up overrides the final | final 90 as make-up → **86** |
| FR-ATT | Only the assigned teacher records attendance | student `POST` → `403` |
| FR-ATT | Re-submitting a date updates, not duplicates | one record after two identical submissions; totals `EXCUSED 1`, `ABSENT 0` |

## 4. How to reproduce

```bash
# 1) database
docker compose up -d db                       # or any PostgreSQL 17 instance
cp .env.example .env                          # set DATABASE_URL and JWT_SECRET

# 2) schema + demo data
npm install
npx prisma migrate deploy
npx prisma db seed                            # Password123! for the demo users

# 3) API
npm run build && node dist/server.js          # http://localhost:3000/health
```

Then repeat the calls listed in section 2 with `curl` (the demo users are `manager_gokay`, `teacher_ahmet`, `student_ali`).

## 5. UI acceptance run (React SPA, #59)

The same flow was repeated through the React app (`web/`, Vite + React + Tailwind +
react-router) on a clean database.

| Screen | Expected | Result |
| :--- | :--- | :--- |
| Login | role-based landing after a valid JWT | Manager lands on the dashboard; demo buttons prefill the accounts |
| Manager dashboard | users, classes, institution summary | 1 student, 1 teacher, classes and preset counters render |
| Teacher → `9-A` → `Matematik` | weights, grades, attendance | 40/60 weights with the "100 %" indicator, grade entry with the make-up checkbox |
| Student → report card | 86 · PASSED after the make-up | **86.00 · PASSED**, course `Matematik` 86 / 100 % |
| Student → attendance | totals and records | matches the API totals |

Screenshots: [`01-login.jpg`](screens/01-login.jpg) · [`02-manager-dashboard.jpg`](screens/02-manager-dashboard.jpg) ·
[`03-teacher-classes.jpg`](screens/03-teacher-classes.jpg) · [`04-teacher-course.jpg`](screens/04-teacher-course.jpg) ·
[`05-student-report.jpg`](screens/05-student-report.jpg)

### Process evidence (Jira and GitHub)

Captured on 14 December during the finalisation; the two follow-up cards (`S3-12`, `S3-13`) were still open in Jira at that moment and are completed by #59/#60.

| Artifact | What it shows | File |
| :--- | :--- | :--- |
| Jira timeline | Sprint 2 and Sprint 3 epics with every card `Done` | [`process/01-jira-sprint-timeline.png`](screens/process/01-jira-sprint-timeline.png) |
| Jira Sprint 3 backlog | 13 work items with owners, points and status | [`process/02-jira-sprint3-backlog.png`](screens/process/02-jira-sprint3-backlog.png) |
| Jira Sprint 3 board | Done 11 / To Do 2 (the follow-up cards) | [`process/03-jira-sprint3-board.png`](screens/process/03-jira-sprint3-board.png) |
| GitHub issues (closed) | Sprint 3 issues closed with links to the PRs | [`process/04-github-issues-closed.png`](screens/process/04-github-issues-closed.png) |
| GitHub issues (open) | Only the final-sprint backlog and the submission card remain | [`process/05-github-issues-open.png`](screens/process/05-github-issues-open.png) |

## 6. Known gaps at the time of this check

* The new auth, attendance and setup modules are exercised by this manual acceptance run but do not yet have dedicated automated unit tests; the overall coverage gate (≥ 50 %) is met at **76.96 % lines / 71.42 % branches**.
* Hybrid scheduling and mock exams (US-05, US-07) remain final-sprint scope.
