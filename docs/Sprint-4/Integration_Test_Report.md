# Integration Test Report

Issue: [#71](https://github.com/K1llly/SENG-321-PROJECT/issues/71) (S4-07).

> **Status: partly complete.** All modules on `main` are covered by real-PostgreSQL integration tests. Scheduling (US-05) is still open until [#82](https://github.com/K1llly/SENG-321-PROJECT/pull/82) (`feature/S4-02-scheduling`) is merged to `main`.

## 1. Results

**21 of 21 test files passed (259 of 259 tests)** in **39.02s** with `RUN_INTEGRATION=1` against PostgreSQL 16 (`ems_test`). Of those, **30 tests** are real-database integration tests across 6 modules.

| Suite | File | Tests | Result | Duration |
| :--- | :--- | :---: | :---: | :---: |
| Auth (US-01) | `tests/integration/auth.integration.test.ts` | 6 | Passed | 1994 ms |
| Classes / capacity (US-02) | `tests/integration/classes.integration.test.ts` | 6 | Passed | 343 ms |
| Attendance (US-03) | `tests/integration/attendance.integration.test.ts` | 5 | Passed | 478 ms |
| Grading / report card (US-03/US-04) | `tests/integration/grading.integration.test.ts` | 3 | Passed | 437 ms |
| Setup wizard (US-06) | `tests/integration/setup.integration.test.ts` | 5 | Passed | 886 ms |
| Mock exams (US-07) | `tests/integration/mock-exams.integration.test.ts` | 5 | Passed | 534 ms |
| Unit & route suites | `tests/*.test.ts` (15 files) | 229 | Passed | — |
| **Total** | **21 files** | **259** | **Passed** | **39.02 s** |

### Code Coverage (v8)

Thresholds enforced by [`vitest.config.mts`](../../vitest.config.mts): **>50%** overall (lines, statements, functions, branches) and **>80%** for grading (lines, branches).

| Scope | Statements | Branches | Functions | Lines | Threshold |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **All files** | **95.59%** | **90.37%** | **95.81%** | **95.65%** | >50% (Pass) |
| `src/modules/grading` | **94.41%** | **87.96%** | **97.61%** | **94.53%** | >80% lines/branches (Pass) |
| `src/modules/attendance` | 82.35% | 86.66% | 75.00% | 81.25% | — (`service`: 100% / 100%) |
| `src/modules/auth` | 91.11% | 89.47% | 90.90% | 91.11% | — (`service`: 95.65% lines) |
| `src/modules/classes` | 97.32% | 93.10% | 100.00% | 97.32% | — |
| `src/modules/mock-exams` | 99.23% | 91.72% | 98.88% | 99.59% | — |
| `src/modules/setup` | 95.55% | 83.33% | 93.75% | 95.34% | — (`service`: 100% lines) |

Additional checks:
- `npm run lint` (`eslint .`): **0 errors, 0 warnings**
- `npm run typecheck` (`tsc --noEmit`): **0 errors**

## 2. Environment

| Item | Value |
| :--- | :--- |
| Base commit | `47fb612` (`main`) |
| Branch | `feat/s4-07-integration-tests` |
| Date | 25 December 2026 |
| OS | Windows |
| Runtime | Node.js `v26.15.1`, npm `11.21.3` (CI uses Node.js 20) |
| Database | PostgreSQL `16-alpine` in Docker container `seng321-postgres` |
| Test database | `ems_test` (dedicated database; `ems` dev database is never touched) |
| ORM / Migrations | Prisma `6.19.3` (all 5 migrations applied via `prisma migrate deploy`) |
| Test runner | Vitest `5.1.2` with `@vitest/coverage-v8` and `supertest` |

### Database Safety Guard

[`tests/setup.ts`](../../tests/setup.ts) enforces that when `RUN_INTEGRATION=1`, the database name in `DATABASE_URL` must contain `test`; otherwise the test runner throws immediately before touching any table. Both local runs and CI target `postgresql://ems:ems@localhost:5432/ems_test?schema=public`.

## 3. Commands

Create the dedicated test database (once, without touching `ems`):

```bash
docker exec seng321-postgres psql -U ems -d postgres -c "CREATE DATABASE ems_test OWNER ems;"
```

Apply migrations and run all tests with integration enabled, coverage, and JUnit output (PowerShell):

```powershell
$env:DATABASE_URL="postgresql://ems:ems@localhost:5432/ems_test?schema=public"
$env:JWT_SECRET="test-secret"
$env:RUN_INTEGRATION="1"
npx prisma migrate deploy
npx vitest run --coverage --reporter=default --reporter=junit --outputFile.junit=test-results/integration-junit.xml
```

Equivalent command on Linux / macOS / CI:

```bash
DATABASE_URL="postgresql://ems:ems@localhost:5432/ems_test?schema=public" \
JWT_SECRET="test-secret" \
RUN_INTEGRATION=1 \
npx prisma migrate deploy && \
npx vitest run --coverage --reporter=default --reporter=junit --outputFile.junit=test-results/integration-junit.xml
```

Quality checks:

```bash
npm run lint
npm run typecheck
```

## 4. Traceability (`US-01` to `US-07`)

| Story | Module / Flow | Integration Test File | Verified Scenarios | Status |
| :--- | :--- | :--- | :--- | :---: |
| **US-01** | Auth & RBAC | `tests/integration/auth.integration.test.ts` | Bcrypt hashing (no plaintext stored, `passwordHash` omitted), duplicate username (`409 USERNAME_TAKEN`), JWT login + signature/claims check, wrong password / unknown / inactive user (`401 INVALID_CREDENTIALS`), `getCurrentUser` active/inactive/missing (`401 UNAUTHORIZED`), role-filtered user listing, HTTP `/auth/login`, `/auth/me`, `/users` RBAC (`401`, `200`, `201`, `403`). | Covered |
| **US-02** | Classes & capacity | `tests/integration/classes.integration.test.ts` | Class creation & remaining capacity, concurrent last-seat enrollment race (`Promise.allSettled`), full-class rejection (`409 CLASS_FULL`), teacher assignment validation (`400 INVALID_TEACHER`), teacher/student read scoping (`403`), duplicate class name (`409 CLASS_EXISTS`). | Covered |
| **US-03** | Attendance | `tests/integration/attendance.integration.test.ts` | Recording `PRESENT`/`ABSENT`/`LATE`/`EXCUSED`, same-day upsert without duplicates, `overAbsenceLimit` triggered strictly by unexcused `ABSENT` exceeding active preset threshold, `classId` filtering, duplicate student (`400 DUPLICATE_STUDENT`), unenrolled student (`400 STUDENT_NOT_ENROLLED`), unassigned teacher (`403 NOT_ASSIGNED`), missing class (`404 CLASS_NOT_FOUND`), student/teacher/manager read scoping (`403`/`404`). | Covered |
| **US-04** | Grading & report cards | `tests/integration/grading.integration.test.ts` | Exam weight configuration, grade entry & weighted average computation (`PASSED`), make-up override on `FINAL`, rejecting finalized report card when weights are incomplete (`422 INCOMPLETE_WEIGHTS`). | Covered |
| **US-05** | Scheduling | *Pending PR #82* | Not yet on `main` (`origin/feature/S4-02-scheduling`). Integration tests should be added once [#82](https://github.com/K1llly/SENG-321-PROJECT/pull/82) is merged. | Open |
| **US-06** | Setup wizard | `tests/integration/setup.integration.test.ts` | Missing preset (`404 PRESET_NOT_FOUND`), creating active preset with template defaults (`UNIVERSITY`), single-row update preserving omitted org fields and clearing explicit `null`, invalid subtype (`400 INVALID_SUBTYPE`), dropping incompatible subtype on institution-type switch, HTTP RBAC on `/setup/presets` and `/setup/preset` (`403` for student, `200` for manager/authenticated reads). | Covered |
| **US-07** | Mock exams | `tests/integration/mock-exams.integration.test.ts` | Template & session persistence, result entry & student read scoping, template/session deletion rules and constraints. | Covered |

## 5. CI & Artifacts

The `integration` job in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) runs on every push and pull request to `main`:

1. Starts a `postgres:16-alpine` service container with `POSTGRES_DB: ems_test` and a `pg_isready` health check.
2. Runs `npm ci`, `npm run prisma:generate`, and `npx prisma migrate deploy` against `ems_test`.
3. Runs `npx vitest run --coverage --reporter=default --reporter=junit --outputFile.junit=test-results/integration-junit.xml` with `RUN_INTEGRATION: "1"`.
4. Uploads the **`integration-report`** artifact (retained for 14 days), containing:
   - `coverage/`: HTML, LCOV, and `json-summary` coverage reports
   - `test-results/integration-junit.xml`: JUnit XML test results

The existing `ci`, `sonarqube`, `web`, and `e2e` jobs and their artifacts remain unchanged.

## 6. Open Items

- **US-05 (Scheduling):** Add `tests/integration/scheduling.integration.test.ts` and update section 4 once PR [#82](https://github.com/K1llly/SENG-321-PROJECT/pull/82) is merged into `main`.
