# Sprint 3 — MVP Demo Script (5 minutes)

**Team:** 23 · **Sprint:** 3 · **Owner:** Alperen Gökay Göktaş (PO) · **Issue:** #55 / `SCRUM-36`
**Purpose:** a repeatable live demo of the working MVP, from a clean database to a report card, with the exact clicks/requests and expected values.

---

## 0. Before the demo (5 minutes before, not during)

```bash
cd <repo>
cp .env.example .env                 # DATABASE_URL + JWT_SECRET
docker compose up -d db              # PostgreSQL 16
npm install
npx prisma migrate deploy
npx prisma db seed                   # 3 demo users, password: Password123!
npm run build && npm start           # http://localhost:3000
```

**Check before starting:** `GET /health` → `{"status":"ok"}` and `http://localhost:3000/api-docs` renders the contract.

| Demo account | Password | Role |
| :--- | :--- | :--- |
| `manager_gokay` | `Password123!` | MANAGER |
| `teacher_ahmet` | `Password123!` | TEACHER |
| `student_ali` | `Password123!` | STUDENT |

> If the web app is running, use the UI; otherwise use the "Try it out" buttons in Swagger UI (`/api-docs`). Both paths hit the same endpoints.

---

## 1. Manager — institution, class and enrollment (60 s)

1. **Login** as `manager_gokay`.
   *Expected:* `200` + JWT; role `MANAGER`; the manager menu opens.
2. **Setup preset** → institution type `HIGH_SCHOOL`, term `2026-2027 Güz`, passing score `70`, absence limit `10` (`PUT /setup/preset`).
   *Expected:* `200`, preset stored; a teacher trying the same call gets `403`.
3. **Create class** `9-A` with capacity `2` (`POST /classes`).
   *Expected:* `201`; the list shows `0/2`.
4. **Create course** `Matematik` (`POST /classes/{id}/courses`), **assign** `teacher_ahmet` (`POST /classes/{id}/teachers`), **enroll** `student_ali` (`POST /classes/{id}/enrollments`).
   *Expected:* `201` each; the class shows `1/2`; enrolling the same student again → `409`.
5. *(Optional, 10 s)* try capacity `0` → **`400`** with a validation message.

## 2. Teacher — weights, grades, attendance (90 s)

1. **Login** as `teacher_ahmet`; open `9-A` → `Matematik`.
2. **Exam weights** `MIDTERM 40` + `FINAL 60` (`PUT /courses/{id}/exam-config`).
   *Expected:* `200`; the UI shows "weights sum to 100".
3. Enter **MIDTERM 80** and **FINAL 60** (`POST /students/{id}/grades`).
   *Expected:* `201` each; a score of `105` → `400`.
4. **Attendance** for today: `PRESENT` (`POST /classes/{id}/attendance`).
   *Expected:* `200/201`; submitting the same date again updates the row instead of duplicating it.

## 3. Student — report card and attendance (60 s)

1. **Login** as `student_ali` (read-only).
2. **Report card** (`GET /students/{id}/report-card?final=true`).
   *Expected:* `Matematik` `weightedAverage: 68`, `status: FAILED` (threshold 70).
3. **Attendance** tab (`GET /students/{id}/attendance`).
   *Expected:* `totalPresent 1`, `totalAbsent 0`, `overAbsenceLimit false`.

## 4. Make-up rule (45 s) — the "wow" moment

1. Back as `teacher_ahmet`: enter **FINAL 90 with `isMakeUp=true`** for the same student.
   *Expected:* `201`; the make-up overrides the final score.
2. Back as `student_ali`: refresh the report card.
   *Expected:* `weightedAverage: 86` (80×0.4 + 90×0.6), `status: PASSED`.

> Talking point: the same calculation drives the MEB/university strategies defined in the SRS; the make-up override is a domain rule, not a UI trick.

## 5. Engineering evidence (45 s)

1. **CI** — open the latest green `CI` run on GitHub Actions: install → Prisma generate → lint → build → tests with coverage → coverage artifact.
2. **Coverage** — `76.96 % lines / 71.42 % branches` (gate 50 %; 80 % on the grading modules).
3. **API docs** — `/api-docs` renders the OpenAPI 3.1 contract used by the tests.
4. **Traceability** — `US-01…US-06` acceptance criteria in `docs/Sprint-2/srs` §4 ↔ `docs/Sprint-3/Acceptance_Evidence.md` ↔ issues #36–#55.

---

## Fallback if something fails live

| Failure | Recovery |
| :--- | :--- |
| Database not seeded | `npx prisma db seed` (idempotent) |
| Port 3000 busy | `PORT=3100 npm start`, open `http://localhost:3100/api-docs` |
| UI not running | demo the same flow from `/api-docs` ("Try it out") |
| Login fails | check `JWT_SECRET` is set; the API returns `401` with `INVALID_CREDENTIALS` |
| Coverage/CI question | show the latest `CI` run page and the uploaded `coverage-report` artifact |

## What to say about the known gaps (be first, not defensive)

- The MVP is **API-first**; the React screens cover login and the core role flows (as specified in Sprint 3 scope).
- New modules are exercised by the acceptance run; dedicated unit tests for auth/attendance/setup are planned for the final sprint.
- `US-05` (scheduling) and `US-07` (mock exams) are final-sprint scope; their data model is already in Prisma.
