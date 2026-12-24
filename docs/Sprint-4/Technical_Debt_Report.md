# Technical Debt Report

Issue: [#74](https://github.com/K1llly/SENG-321-PROJECT/issues/74) (S4-10, SCRUM-47). The first scan and its report are in [#78](https://github.com/K1llly/SENG-321-PROJECT/pull/78) (issue [#73](https://github.com/K1llly/SENG-321-PROJECT/issues/73)).

**Result:** no blocker or high findings are left, and Security, Reliability and Maintainability are all rated A. Open findings went from 65 to 51 and technical debt from 8 h 58 min to 7 h 20 min.

## 1. Scans

| | Before | After |
|---|---|---|
| Commit | [`6062430`](https://github.com/K1llly/SENG-321-PROJECT/commit/6062430) (`main`) | `3fcb0d8` (this branch) |
| Date | 23 December 2026 | 23 December 2026 |
| Tests in the coverage run | 157 | 164 |

Both scans ran on a local SonarQube Community Build 26.10.0 with the "Sonar way comprehensive" profile and the scan settings from #78. SonarQube Cloud is not set up yet, so there is no public link. The Community Build does not check for injection vulnerabilities such as SQL injection or XSS.

The baseline in #78 (49 findings) was an older commit. "Before" is a new scan, because #62, #63 and #64 were merged in between and the count went up by 16. This way the comparison only shows the fixes in this branch.

## 2. Before and after

| Metric | Before | After |
|---|---|---|
| Quality Gate | Passed | Passed |
| Security rating | C (1 finding) | **A** (0) |
| Reliability rating | C (3 findings) | **A** (0) |
| Maintainability rating | A (63 findings) | A (51) |
| Blocker findings | 0 | 0 |
| High findings | 3 | **0** |
| Medium findings | 18 | 8 |
| Low findings | 46 | 43 |
| All open findings | 65 | 51 |
| Technical debt | 8 h 58 min | 7 h 20 min |
| Technical debt ratio | 0.4% | 0.3% |
| Cognitive complexity | 419 | 372 |
| Coverage, API only (lines / conditions) | 72.0% (75.4% / 65.8%) | 72.2% (75.2% / 66.6%) |
| Duplicated lines | 0.0% | 0.0% |

One finding can count for two qualities or severities, so those rows can add up to more than the total.

**Quality Gate:** passed on both scans. The gate only looks at code committed after the previous scan, which here is the second commit of this branch (the organization page). It checked "no new issues" and duplication. Its coverage condition was not evaluated, because no new API lines had to be covered.

This meets QM-06 (A ratings) and QM-07 (debt ratio at most 5%) of the [Quality Measures Specification](../Sprint-2/Quality_Measures_Specification.md). QM-06 was not met before.

## 3. Fixed findings

| Finding | Where | Fix |
|---|---|---|
| Cognitive complexity 19 and 37, limit 15 (`S3776`, 2 high) | `grading.service.ts` | Report card calculation split into small functions, same results |
| Cognitive complexity (`S3776`, high), added in [#64](https://github.com/K1llly/SENG-321-PROJECT/pull/64) | `OrganizationPage.tsx` | Each wizard step is its own component, rules moved to small functions |
| CORS accepts every origin (`S5122`, security) | `src/app.ts` | Only the live site is allowed, plus localhost outside production. `CORS_ORIGINS` replaces the list |
| `autoFocus` hurts accessibility (`S9379`, reliability) | `OrganizationPage.tsx` | Removed |
| Promise not marked (`S9383`, reliability) | `TeacherClassesPage.tsx` | Marked with `void`; errors are caught inside |
| Ambiguous spacing (`S6772`, reliability) | `TeacherCoursePage.tsx` | Label text put in its own element |
| Nested ternaries and template literal (`S3358`, `S4624`, 6 medium) | `OrganizationPage.tsx` | Moved to small functions |
| `find` used as a check (`S7754`, low) | `grading.service.ts` | Replaced with `some` |

No finding was accepted as an exception or marked as a false positive.

**CORS and the live site:** the allowed address is `https://team23ems.vercel.app`, as in [Deployment.md](../Sprint-3/Deployment.md). It returned 404 on 23 December 2026 while the API was up. If the web app moves to another address, set `CORS_ORIGINS` on the `ems-api` project, or the browser will block its API calls.

**How the behaviour was checked:** 164 unit and route tests (7 new ones for CORS), 9 integration tests on PostgreSQL and the 41 E2E tests from [#79](https://github.com/K1llly/SENG-321-PROJECT/pull/79) pass. The E2E tests cover report cards, make-up grades and the organization setup. The integration tests ran before the organization page change, which only touches the web app.

## 4. Remaining items

All 51 are maintainability findings, 8 medium and 43 low. Owners are **proposed** from who wrote the code; they are not agreed yet.

| Priority | Finding | Count | Effort | Where | Proposed owner |
|---|---|---|---|---|---|
| 1 | Nested ternaries (`S3358`, medium) | 4 | 20 min | `ClassesPage`, `StudentReportPage`, `UsersPage` | Berkay |
| 2 | Use `<dialog>` and `<output>` instead of roles (`S6819`, medium) | 2 | 10 min | `Shell.tsx`, `ui.tsx` | Muhammed, Berkay |
| 3 | Nested template literal (`S4624`) and context value recreated on every render (`S6481`), medium | 2 | 15 min | `api.ts`, `auth.tsx` | Berkay |
| 4 | Deprecated Zod API (`S1874`, low) | 18 | 4 h 30 min | Schemas and controllers: attendance, auth, setup (7); classes, grading (11) | Muhammed (7), Berkay (11) |
| 5 | Props not read-only (`S6759`, low) | 15 | 1 h 15 min | `ui.tsx` (8), `OrganizationPage` (4), `Shell.tsx` (2), `auth.tsx` (1) | Berkay, Muhammed |
| 6 | `await` inside a loop (`S9382`, low) | 5 | 25 min | `grading.service.ts` (4), `seed.ts` (1) | Berkay, Muhammed |
| 7 | Small style findings (`S6582`, `S6606`, `S7755`, low) | 5 | 25 min | Middleware, attendance, auth, setup, `ui.tsx` | Muhammed, Berkay |

Item 4 is more than half of the remaining debt and is a mechanical change. Item 6 needs a decision for each case: some calls run one after another on purpose.

**Not counted by SonarQube as debt:** the attendance, auth and setup modules have almost no unit tests (0% to 5% in their services). The E2E tests cover their main flows. The owner of these tests is still to be agreed.

## 5. Screenshots

| | Before | After |
|---|---|---|
| Overview and Quality Gate | ![Before](screens/technical-debt/before/01-overview-quality-gate.jpg) | ![After](screens/technical-debt/after/01-overview-quality-gate.jpg) |
| Issues | ![Before](screens/technical-debt/before/02-issues.jpg) | ![After](screens/technical-debt/after/02-issues.jpg) |
| Coverage | ![Before](screens/technical-debt/before/03-coverage.jpg) | ![After](screens/technical-debt/after/03-coverage.jpg) |
| Duplications | ![Before](screens/technical-debt/before/04-duplications.jpg) | ![After](screens/technical-debt/after/04-duplications.jpg) |
| Cognitive complexity | ![Before](screens/technical-debt/before/05-cognitive-complexity.jpg) | ![After](screens/technical-debt/after/05-cognitive-complexity.jpg) |
| Technical debt | ![Before](screens/technical-debt/before/06-technical-debt.jpg) | ![After](screens/technical-debt/after/06-technical-debt.jpg) |
