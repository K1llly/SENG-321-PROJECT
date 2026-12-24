# SonarQube Report

Issue: [#73](https://github.com/K1llly/SENG-321-PROJECT/issues/73) (S4-09, SCRUM-46). The findings of the first scan were fixed in [#74](https://github.com/K1llly/SENG-321-PROJECT/issues/74), see the [Technical Debt Report](Technical_Debt_Report.md).

**Result:** the Quality Gate passes on `main`. There are no blocker or high findings, and Security, Reliability and Maintainability are all rated A.

## 1. How the scan runs

The team has no SonarQube Cloud project, so CI starts its own SonarQube server. The `sonarqube` job in [`ci.yml`](../../.github/workflows/ci.yml) runs on every pull request to `main` and every push to `main`:

1. It starts SonarQube Community Build 26.10.0 as a temporary service. No secret or outside account is needed.
2. It downloads the coverage report from the `ci` job.
3. [`scripts/sonar-scan.mjs`](../../scripts/sonar-scan.mjs) selects the rules, creates the team's Quality Gate, scans the code and checks the gate.
4. The job fails if the gate fails. The result table is on the summary page of the CI run, and the full data (`gate`, `measures` and `issues`) is in the `sonarqube-report` artifact for 14 days.

The server is deleted with the job, so there is no permanent project page to link. The CI run is the evidence.

### Run the same scan locally

This needs Docker and Node.js 22.12 or newer. The script expects a new server on each run.

```bash
npm install && npm ci --prefix web
npm run test:coverage
docker run -d --name sonar-scan -p 127.0.0.1:9000:9000 -e SONAR_FORCEAUTHENTICATION=false sonarqube:26.10.0.133078-community
node scripts/sonar-scan.mjs
```

The results are printed, saved in `sonar-report/`, and can be opened at http://localhost:9000. Remove the server with `docker rm -f sonar-scan`.

## 2. Scan details

| Item | Value |
|---|---|
| Scanned code | `main` at [`57c273c`](https://github.com/K1llly/SENG-321-PROJECT/commit/57c273c48ce092022056c834699c59631cc3028c), which includes #77 and #81 |
| Date | 24 December 2026 |
| CI run | [Run 51581217304](https://github.com/K1llly/SENG-321-PROJECT/actions/runs/51581217304), the first scan in CI: Quality Gate passed |
| Rules | Sonar way comprehensive (TypeScript 439 rules, CSS 40 rules) |
| Scope | `src/`, `web/src/`, `prisma/` and `index.ts`: 5,177 lines of code |
| Coverage source | `coverage/lcov.info` from `npm run test:coverage` (229 tests) |

The server's default rule set, "Sonar way core" (198 TypeScript rules), found only 2 problems and no technical debt in the first scan. The comprehensive set is used because it checks maintainability in more depth.

## 3. Quality Gate

The built-in "Sonar way" gate only checks new code. A temporary server has no earlier scan to compare with, so that gate would pass without checking anything. The team's own gate checks the **whole code base** against the [Quality Measures Specification](../Sprint-2/Quality_Measures_Specification.md) instead:

| Plan | Check | Target | Result | Met |
|---|---|---|---|---|
| QM-01 | Line coverage (API) | at least 50% | 83.0% | Yes |
| QM-05 | Blocker findings | 0 | 0 | Yes |
| QM-05 | High findings | 0 | 0 | Yes |
| QM-06 | Security rating | A | A | Yes |
| QM-06 | Reliability rating | A | A | Yes |
| QM-06 | Maintainability rating | A | A | Yes |
| QM-07 | Technical debt ratio | at most 5% | 0.4% | Yes |
| QM-08 | Duplicated lines | at most 3% | 0.8% | Yes |
| QM-09 | Security hotspots reviewed | 100% | No hotspots | Yes |

QM-05 and QM-08 are written for new code in the plan. Checking the whole code base is stricter: a finding that is already on `main` also fails the gate.

**The gate was tested with a real problem:** with the CORS restriction removed on purpose, the Security rating dropped to C and the script exited with an error.

![Overview and Quality Gate](screens/sonarqube/current/01-overview-quality-gate.jpg)

![Quality Gate conditions](screens/sonarqube/current/02-gate-conditions.jpg)

The screenshots in this report are from the same script on a local server. The CI run above gave the same results.

## 4. Metrics

| Metric | First scan (`54fc03b`, 23 Dec) | Now (`57c273c`, 24 Dec) |
|---|---|---|
| Lines of code | 3,728 | 5,177 |
| Security | C (1 finding) | **A** (0) |
| Reliability | C (1 bug) | **A** (0) |
| Maintainability | A | A (61 findings) |
| Blocker / high findings | 0 / 2 | **0 / 0** |
| Medium / low findings | 10 / 38 | 9 / 52 |
| All open findings | 49 | 61 |
| Technical debt | 7 h 16 min (0.4%) | 9 h 20 min (0.4%) |
| Coverage, API only | 74.7% (lines 76.8%, conditions 70.5%) | 80.0% (lines 83.0%, conditions 74.2%) |
| Duplicated lines | 0.0% | 0.8% |
| Cognitive complexity | 349 | 436 |
| Cyclomatic complexity | 600 | 914 |

The code grew by about 39% between the two scans (#62, #63, #64, #77 and #81), so the totals went up while the ratings improved.

**Coverage scope:** only the API (`src/`) is measured, the same scope as `vitest.config.mts`. The web app (`web/`) is scanned for problems, but it has no unit tests and is left out of the coverage figure.

**Security scope:** the Community Build does not check for injection vulnerabilities such as SQL injection or XSS.

## 5. Open findings

None of them blocks the gate. All are maintainability findings.

| Severity | Finding | Where |
|---|---|---|
| Medium | Nested ternaries (`S3358`, 5) | `mock-exams.service.ts`, `ClassesPage`, `StudentReportPage`, `UsersPage` (2) |
| Medium | ARIA role instead of an HTML element (`S6819`, 2) | `Shell.tsx`, `ui.tsx` |
| Medium | Nested template literal (`S4624`), context value recreated on every render (`S6481`) | `api.ts`, `auth.tsx` |
| Low | Deprecated Zod API (`S1874`, 25) | Schemas and controllers in `src/modules/` |
| Low | Component props not read-only (`S6759`, 15) | Web components and pages |
| Low | `await` inside a loop (`S9382`, 5) | `grading.service.ts` (4), `prisma/seed.ts`; some may be intentional |
| Low | Optional chaining (`S6582`, 4) and other style findings (`S7755`, `S6644`, `S6606`, 3) | `src/`, `ui.tsx` |

The plan for these findings is in the [Technical Debt Report](Technical_Debt_Report.md).

![Issues](screens/sonarqube/current/03-issues.jpg)

## 6. More screenshots

**Coverage.** The attendance, auth and setup modules still have almost no unit tests.

![Coverage](screens/sonarqube/current/04-coverage.jpg)

**Duplications**

![Duplications](screens/sonarqube/current/05-duplications.jpg)

**Cognitive complexity**

![Cognitive complexity](screens/sonarqube/current/06-cognitive-complexity.jpg)

**Technical debt.** SonarQube counts a day as 8 hours, so "1d 1h" is 9 h 20 min, rounded.

![Technical debt](screens/sonarqube/current/07-technical-debt.jpg)

### First scan, before the fixes

![First scan: overview](screens/sonarqube/before/01-overview-quality-gate.jpg)

![First scan: issues](screens/sonarqube/before/02-issues.jpg)

The other four screenshots of the first scan are in [`screens/sonarqube/before/`](screens/sonarqube/before/).

## 7. SonarQube Cloud

Cloud is optional now. Its advantages are a permanent project page, history and pull request comments. The repository owner would have to import the repository there and add a token.
