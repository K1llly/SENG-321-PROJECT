# SonarQube Report

Issue: [#73](https://github.com/K1llly/SENG-321-PROJECT/issues/73) (S4-09, SCRUM-46). Findings are fixed in [#74](https://github.com/K1llly/SENG-321-PROJECT/issues/74) (S4-10, SCRUM-47).

> **Status: baseline from a local scan.** The SonarQube Cloud project and the `SONAR_TOKEN` secret do not exist yet, so there is no public project link and the CI scan is skipped. This report will be updated after the first Cloud scan.

## 1. Scan details

| Item | Value |
|---|---|
| Scanned commit | [`54fc03b`](https://github.com/K1llly/SENG-321-PROJECT/commit/54fc03bfa61d71ec3190c3c2d4be6ab96b68a967) (`main` at the time; #62, #63 and #64 were merged later and are not included) |
| Date | 23 December 2026 |
| Server | SonarQube Community Build 26.10.0 in a local Docker container |
| Project link | Not available yet (needs SonarQube Cloud) |
| Quality profile | Sonar way comprehensive (TypeScript 439 rules, CSS 40 rules) |
| Scope | `src/`, `web/src/`, `prisma/` and `index.ts`: 3,728 lines of code |
| Coverage source | `coverage/lcov.info` from `npm run test:coverage` (157 tests) |

The default profile of this server, "Sonar way core" (198 TypeScript rules), reported only 2 findings and no technical debt on the same commit. The comprehensive profile is used as the baseline because it also checks maintainability in more depth. SonarQube Cloud may use a different default profile, so results are only comparable when the profile is the same.

## 2. Quality Gate

**Result: Passed** ("Sonar way" gate).

This is weak evidence for now. The gate only checks *new* code, and no code changed since the first analysis, so the only condition evaluated was "no new issues". The coverage and duplication conditions had nothing to measure.

![Overview and Quality Gate](screens/sonarqube/before/01-overview-quality-gate.jpg)

## 3. Metrics

| Metric | Value | Rating |
|---|---|---|
| Bugs | 1 | Reliability C |
| Vulnerabilities | 1 | Security C |
| Code smells | 47 | Maintainability A |
| Security hotspots | 0 | A |
| Technical debt | 7 h 16 min (ratio 0.4%) | A |
| Coverage | 74.7% (lines 76.8%, conditions 70.5%) | - |
| Duplicated lines | 0.0% | - |
| Cognitive complexity | 349 | - |
| Cyclomatic complexity | 600 | - |

Findings by severity: 0 blocker, 2 high, 10 medium, 38 low. There are 49 findings in total; one of them counts as medium for maintainability and low for reliability.

**Coverage scope:** only the API (`src/`) is measured, the same scope as `vitest.config.mts`. The web app (`web/`) is scanned for issues, but it has no unit tests and is left out of the coverage figure.

**Security scope:** the Community Build does not check for injection vulnerabilities such as SQL injection or XSS.

### Against the quality plan

Targets come from the [Quality Measures Specification](../Sprint-2/Quality_Measures_Specification.md).

| ID | Target | Result | Met |
|---|---|---|---|
| QM-04 | Quality Gate passed on every PR | Passed locally, not running in CI yet | Partly |
| QM-05 | 0 new blocker and critical issues | 0 new | Yes |
| QM-06 | Reliability, Security and Maintainability rated A | C, C, A | **No** |
| QM-07 | Technical debt ratio at most 5% | 0.4% | Yes |
| QM-08 | Duplicated lines on new code at most 3% | No new code yet, 0.0% overall | Yes |
| QM-09 | 100% of security hotspots reviewed | No hotspots | Yes |

## 4. Findings and action list

| Priority | Finding | Where | Action |
|---|---|---|---|
| 1 | Cognitive complexity 19, limit 15 (`S3776`, high, 2 findings) | `src/modules/grading/grading.service.ts` lines 274 and 341 | Split into smaller functions; the existing grading tests protect the behaviour |
| 2 | CORS accepts every origin (`S5122`, vulnerability) | `src/app.ts` line 15 | Allow only the web app's origins |
| 3 | Promise is not awaited or marked (`S9383`, bug) | `web/src/pages/TeacherClassesPage.tsx` line 20 | Mark it with `void`; errors are already caught inside |
| 4 | Ambiguous spacing after an element (`S6772`) | `web/src/pages/TeacherCoursePage.tsx` line 251 | Make the space explicit |
| 5 | Nested ternaries (`S3358`, 4 findings) | `ClassesPage`, `StudentReportPage`, `UsersPage` (2) | Extract into variables or small components |
| 6 | Other medium findings (`S6819`, `S4624`, `S6481`) | `ui.tsx`, `api.ts`, `auth.tsx` | Fix one by one |
| 7 | Deprecated Zod API (`S1874`, 17 findings: 13 string format methods, 4 `ZodTypeAny`) | Schemas and controllers in `src/modules/` | Replace with the current Zod API |
| 8 | Component props not read-only (`S6759`, 10 findings) | `Shell.tsx`, `ui.tsx`, `auth.tsx` | Mark the props as `Readonly` |
| 9 | Other low findings (`S9382`, `S6582`, `S7755`, `S7754`, 10 findings) | `src/`, `prisma/seed.ts`, `ui.tsx` | Fix or document; some sequential `await` calls may be intentional |

Items 1 to 4 come first: item 1 clears the high findings, and items 2 to 4 are needed for the A ratings in QM-06. All items are open and are handled in #74.

![Issues](screens/sonarqube/before/02-issues.jpg)

## 5. Screenshots

**Coverage.** The attendance, auth and setup modules have almost no unit tests.

![Coverage](screens/sonarqube/before/03-coverage.jpg)

**Duplications**

![Duplications](screens/sonarqube/before/04-duplications.jpg)

**Cognitive complexity.** `grading.service.ts` is the most complex file (85).

![Cognitive complexity](screens/sonarqube/before/05-cognitive-complexity.jpg)

**Technical debt**

![Technical debt](screens/sonarqube/before/06-technical-debt.jpg)

## 6. CI setup

- `sonar-project.properties` holds the scan settings. It contains no token.
- The `ci` job in `.github/workflows/ci.yml` runs the scan after the coverage step and fails if the Quality Gate fails. Without the `SONAR_TOKEN` secret the scan is skipped and the rest of CI runs as before.

To switch it on, the repository owner needs to:

1. Import the repository in SonarQube Cloud and turn off Automatic Analysis.
2. Add the token as the Actions secret `SONAR_TOKEN`.
3. Add the organization key as the Actions variable `SONAR_ORGANIZATION`.
4. Check that the project key matches `sonar.projectKey` in `sonar-project.properties`.

The default gate asks for 80% coverage on new code. The quality plan sets the team's threshold at 50%, so the gate should be adjusted if the Cloud plan allows it.
