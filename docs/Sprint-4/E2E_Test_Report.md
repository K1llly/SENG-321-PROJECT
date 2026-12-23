# E2E Test Report

Issue: [#72](https://github.com/K1llly/SENG-321-PROJECT/issues/72) (S4-08, SCRUM-45).

> **Status: partly complete.** All flows whose screens are on `main` are covered. Scheduling (US-05) and mock exams (US-07) have no screens on `main` yet, so their tests are still open (section 4).

## 1. Result

**41 of 41 tests passed** in 12.7 seconds, with no retries.

| Item | Value |
|---|---|
| Tested commit | `7386295` (branch `feature/S4-08-e2e`, based on `main` at `6062430`) |
| Date | 23 December 2026 |
| Where | Clean clone on a local macOS machine |
| Browser | Google Chrome 159, headless |
| Test tool | Playwright 1.66.1, Node.js 26.14 |
| Database | PostgreSQL 16.16 in a temporary Docker container |
| Web app | Production build (`vite build`), served by `vite preview` |

The CI job uses Node.js 20, Playwright's own Chromium and a PostgreSQL 16 service. Its results are on the pull request and in the `e2e-report` artifact.

![Playwright HTML report](screens/e2e/01-html-report.jpg)

## 2. What is covered

| Flow | Story | Checks | Tests |
|---|---|---|---|
| Sign in | US-01 | Each role lands on its own page; a wrong password is rejected; logging out closes the session | 5 |
| Manager | US-06, US-02 | Setup wizard; create a student account, class and course; assign a teacher; enroll a student; a full class accepts nobody else | 2 |
| Teacher | US-04, US-03 | Weights must add up to 100%; grade and make-up entry; attendance and correcting the same day | 3 |
| Student | US-04, US-03 | Report card goes from `FAILED` (34.00) to `PASSED` (64.00) after a make-up; attendance counts and the absence warning | 2 |
| Permissions | All | 27 requests that must return `403`; the assigned teacher can do the same actions; a student gets no data on a manager page | 29 |

The `403` requests are sent directly to the API, because the web app hides these actions. Every request body is valid, so only the permission check can reject it. They include a teacher who is not assigned to the class and a student who asks for another student's data.

## 3. How reliable the tests are

- **Stability:** the suite ran three times in a row, 123 of 123 passed.
- **They catch real bugs:** three bugs were added to a separate copy of the code, and each one made a test fail.

| Added bug | Failing test |
|---|---|
| Any role can create a class | Permissions: teacher and student cannot create a class |
| The absence warning appears five days late | Student: attendance page |
| The web app sends a make-up score as a normal final | Teacher: grades and make-up |

## 4. Open items

| Item | Waiting for |
|---|---|
| Scheduling tests (US-05) | The scheduling screens and API on `main` |
| Mock exam tests for teacher and student (US-07) | [#77](https://github.com/K1llly/SENG-321-PROJECT/pull/77) and the mock exam screens on `main` |

Not covered: other browsers, phone screen sizes, and the live site. The suite deletes its data, so it must never run against the live database.

## 5. How to run it

Requirements: Node.js 20 or newer, and Docker.

```bash
cp .env.example .env            # only if .env does not exist yet
docker compose up -d
npm ci
npm --prefix web ci
npx playwright install chromium
npm run test:e2e
npx playwright show-report
```

- The suite starts the API (port 3100) and the web app (port 5174) itself.
- It creates its own database, `ems_e2e`, applies all migrations, clears it and adds the demo users. The development database is not touched.
- `E2E_DATABASE_URL` selects another database. The suite stops unless it is local and has `e2e` in its name.
- `E2E_BROWSER_CHANNEL=chrome` uses the installed Chrome instead of downloading Chromium.

## 6. CI

The `e2e` job in [`ci.yml`](../../.github/workflows/ci.yml) runs on every push and pull request to `main`. It uploads the `e2e-report` artifact, kept for 14 days:

- `playwright-report/`: HTML report
- `test-results/junit.xml`: JUnit results
- `test-results/`: a screenshot and a trace for each failed test
