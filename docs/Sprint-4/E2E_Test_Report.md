# E2E Test Report

Issue: [#72](https://github.com/K1llly/SENG-321-PROJECT/issues/72) (S4-08, SCRUM-45).

> **Status: complete for every flow that has an API or a screen.** Scheduling (US-05) is tested through the web app. Mock exams (US-07) are tested through the API, because they have no screens yet (section 4).

## 1. Result

**83 of 83 tests passed** in 18.7 seconds, with no retries.

| Item | Value |
|---|---|
| Tested commit | `a22c98f` (branch `feature/S4-08-scheduling-e2e`, includes `main` at `47fb612` and [#82](https://github.com/K1llly/SENG-321-PROJECT/pull/82) at `bae81ee`) |
| Date | 25 December 2026 |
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
| Scheduling | US-05 | See below | 6 |
| Mock exams (API) | US-07 | See below | 6 |
| Permissions | All | 57 requests that must return `403`, 14 of them for mock exams and 16 for scheduling; the assigned teacher can do the same actions; a student gets no data on a manager page | 59 |

**Scheduling.** The tests use the availability and timetable pages:

- A teacher closes a period. It is still closed after a reload, the manager sees it, and auto-fill does not use it.
- Auto-fill keeps a pinned lesson and only adds the missing hours, also when it runs twice. The manager can unpin and delete a lesson.
- A lesson that does not fit is listed under "Unplaced blocks" with the reason.
- A teacher cannot be placed in two classes at the same time or in a closed period.
- The teacher and the student see nothing while the timetable is a draft. After publishing they see only their own lessons, and a later change makes it a draft again.
- A timetable in which a teacher is booked twice cannot be published (checked through the API).

**Mock exams.** The tests sign in as each role and send the same requests a screen would send:

- The manager creates a template and an exam session, the teacher enters results, and each student sees only their own row. Blank answers, section nets and the total net are checked.
- Results over the question count are rejected, and the teacher can correct saved results.
- A teacher of another class gets `403`, and nothing is stored.
- A template that an exam uses cannot be changed or deleted.
- A mock exam does not change the official report card.
- `affectsFinalGrade` is rejected at high schools and universities and accepted for private courses. It is switched off again when the institution becomes a school.

The `403` requests are sent directly to the API, because the web app hides these actions. Every request body is valid, so only the permission check can reject it. They include a teacher who is not assigned to the class and a student who asks for another student's data.

## 3. How reliable the tests are

- **Stability:** the suite ran three times in separate clean clones, 249 of 249 passed.
- **They catch real bugs:** 16 bugs were added to a separate copy of the code, one at a time, and each one made a test fail. The first three were checked on 23 December, the mock exam bugs on 24 December and the scheduling bugs on 25 December.

| Added bug | Failing test |
|---|---|
| Any role can create a class | Permissions: teacher and student cannot create a class |
| The absence warning appears five days late | Student: attendance page |
| The web app sends a make-up score as a normal final | Teacher: grades and make-up |
| A student sees every student's mock exam results | Mock exams: a student sees only their own |
| The total net adds up the rounded section nets | Mock exams: a student sees only their own |
| The final grade lock is not applied when an exam is read | Mock exams: only private courses |
| Any teacher can save mock exam results | Mock exams: a teacher of another class |
| Auto-fill counts pinned hours again | Scheduling: auto-fill keeps pinned lessons |
| Auto-fill deletes pinned lessons | Scheduling: auto-fill keeps pinned lessons |
| Teacher availability is ignored | Scheduling: unavailable period, unplaced lesson, refused lesson |
| A teacher can be booked twice at the same time | Scheduling: double booking, publishing |
| Publishing does not check for conflicts | Scheduling: a double-booked timetable |
| Students see the draft timetable | Scheduling: visible only after publishing |
| A teacher sees every class's lessons | Scheduling: visible only after publishing |
| A new lesson leaves the timetable published | Scheduling: visible only after publishing |
| A teacher can read another teacher's availability | Permissions: another teacher's availability |

## 4. Open items

| Item | Waiting for |
|---|---|
| Mock exam tests through the web app (US-07) | The mock exam screens; the API flow is covered until then |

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
