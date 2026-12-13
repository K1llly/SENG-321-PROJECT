# Sprint 3 — Implementation Notes (MVP API)

**Course:** SENG 321 Software Engineering · **Sprint:** 3 (Working MVP)
**Author:** Berkay Kervan (Lead Software Architect)
**Jira / Issue Reference:** S3-03, S3-05
**API contract:** [`api/seng321-project.yaml`](../../api/seng321-project.yaml)

---

## 1. Overview

Sprint 3 turns the Sprint 2 specification into a working, API-first MVP. The backend is a
**Modular Monolith** (Controller -> Service -> Repository/ORM) built with **TypeScript + Express +
Prisma + PostgreSQL** and tested with **Vitest**. The OpenAPI contract is the single source of truth
for request/response shapes, and `prisma/schema.prisma` is the single source of truth for the data
model.

This document records the module layout, the data model, and the decisions that were left open at
the end of Sprint 2.

---

## 2. Technology stack

| Layer | Technology |
| :--- | :--- |
| Language / runtime | TypeScript on Node.js (>= 20) |
| Web framework | Express |
| ORM / migrations | Prisma ORM (versioned migrations) |
| Database | PostgreSQL |
| Security | JWT bearer tokens + `bcrypt` password hashes, role-based middleware |
| Testing | Vitest (unit, route and real-PostgreSQL integration tests) |
| Quality | ESLint + `tsc --noEmit` + coverage report |

---

## 3. Module overview

| Module | Status | Responsibilities | Key endpoints |
| :--- | :--- | :--- | :--- |
| **Classes & capacity** | Implemented | Create classes, courses and teacher assignments; enroll students with an atomic capacity check. | `GET/POST /classes`, `GET /classes/{classId}`, `GET/POST /classes/{classId}/courses`, `POST /classes/{classId}/teachers`, `POST /classes/{classId}/enrollments` |
| **Grading & report card** | Implemented | Configure exam weights, enter grades, compute weighted averages with make-up override. | `GET/PUT /courses/{courseId}/exam-config`, `POST /students/{studentId}/grades`, `GET /students/{studentId}/report-card` |
| **Auth & RBAC** | Implemented | JWT login, current-user profile and manager-only user management with role-based middleware. | `POST /auth/login`, `GET /auth/me`, `GET/POST /users` |
| **Setup** | Implemented | Persist the institution preset (type, term, passing score, absence threshold); managers can list templates and update it. | `GET /setup/presets`, `GET/PUT /setup/preset` |
| **Attendance** | Implemented | Record `PRESENT`/`ABSENT`/`LATE`/`EXCUSED` attendance per class and date and expose a student's absence totals. | `POST /classes/{classId}/attendance`, `GET /students/{studentId}/attendance` |

All routers are mounted in `src/app.ts`: `/auth`, `/users`, `/classes`, `/courses`, `/students`
and `/setup`, plus the attendance routes mounted at the application root
(`/classes/{classId}/attendance`, `/students/{studentId}/attendance`).

Modules follow the same internal layout: `<module>.schema.ts` (Zod validation), `.service.ts`
(domain logic and Prisma access), `.controller.ts` (HTTP mapping) and `.routes.ts` (Express router
with authentication/authorization).

---

## 4. Data model additions

The Sprint 2 class diagram was intentionally conceptual. The implemented Prisma schema
(`prisma/schema.prisma`) refines it with the following entities:

- **`Course`** — a class/section can contain several courses. A `Classroom` has many `Course`
  rows, and each course owns its own exam configuration and report cards.
- **`CourseTeacher`** — a many-to-many mapping between `Course` and `User` (teachers). A course can
  be taught by more than one teacher, and a teacher can teach several courses.
- **`ReportCard`** — keyed by `(enrollmentId, courseId)`, so report cards are computed per course.
- **`TeacherAvailability` / `ScheduleSlot`** — added to prepare US-05 (hybrid scheduling) without
  implementing the scheduling engine in this sprint.

`Enrollment`, `Attendance`, `ExamConfig` and `Grade` keep the Sprint 2 shape, with `Grade.isMakeUp`
used for the make-up override.

---

## 5. Resolved Sprint 2 decisions

| Open item (Sprint 2) | Sprint 3 decision |
| :--- | :--- |
| `Course` entity and multi-teacher mapping | Added `Course` + `CourseTeacher`; report cards are per course. |
| `422` vs. provisional report card | Incomplete exam weights -> `PROVISIONAL` (`200`). `final=true` with weights != 100 -> `422`. |
| Endpoint alignment | Operations use the contract paths (`/auth/login`, `/classes`, `/students/{studentId}/report-card`). |
| Role / login naming | Roles are `MANAGER` / `TEACHER` / `STUDENT`; login uses `username`. |

---

## 6. Domain invariants

1. **Capacity integrity (no double-booking):** `enrollStudent` locks the classroom row
   (`SELECT ... FOR UPDATE`) and runs the remaining-seat check plus the insert inside a single
   transaction. A full class returns `409 CLASS_FULL`.
2. **Exam weight validation:** the active exam weights of a course must sum to `100`
   (`422 INVALID_WEIGHT_SUM` otherwise). Removing an exam type that already has grades is rejected
   (`409 EXAM_CONFIG_IN_USE`).
3. **Grade range and ownership:** scores must be `0..100` (`400` otherwise), and only the teacher
   assigned to the course may configure weights or enter grades (`403` otherwise).
4. **Make-up override:** a make-up score replaces the regular final score during weighted-average
   calculation.
5. **Report card visibility:** a `STUDENT` may only read their own report card (`403` otherwise).
6. **Class and course visibility:** a `MANAGER` sees all classes; a `TEACHER` only the classes and
   courses they are assigned to; a `STUDENT` only the classes they are enrolled in. `GET
   /classes/{classId}`, the course list and the exam configuration return `403` for an unassigned
   teacher or a non-enrolled student, and a student's class detail hides other enrollments.
7. **Make-up entry:** a make-up is entered with `isMakeUp: true` on the `FINAL` exam only; `MAKEUP`
   is not a weighted exam type and is rejected otherwise (`400`).
8. **Per-class pass threshold:** the passing score is resolved from the class's own institution
   preset, and the weighted average is rounded to two decimals before the comparison.

---

## 7. Testing and quality

- **Unit / route tests:** validation schemas, service logic with a mocked Prisma client, and route
  + auth behaviour with `supertest`.
- **Integration tests:** run against a dedicated `ems_test` PostgreSQL database (create it and apply
  migrations to it with `prisma migrate deploy`) and are gated by `RUN_INTEGRATION=1`. The runner
  refuses to start when the database name does not contain `test`, so the dev database is never wiped.
- **Coverage:** `npm run test:coverage` writes an HTML/LCOV report to `coverage/`.

See [`README.md`](../../README.md#sprint-3--working-mvp-api) for the exact run and test commands.
