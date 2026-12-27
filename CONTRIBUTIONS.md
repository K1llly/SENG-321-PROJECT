# Team 23 — Contributions

**Project:** Education Management System (Modular OBS) · **Course:** SENG 321, Ankara Bilim University
**Repository:** https://github.com/K1llly/SENG-321-PROJECT
**Team size:** 6 · **Last updated:** 27 December 2026 (Final submission)

Every team member works from their own GitHub account on a `feature/*` or `docs/*` branch and merges through a reviewed Pull Request; the links below are the evidence for each sprint.

| Sprint | Scope | Evidence |
| :--- | :--- | :--- |
| Sprint 1 | Project foundation, RACI, Git-Flow, OpenAPI draft, initial backlog | [Release sprint-1](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-1) · PRs [#5](https://github.com/K1llly/SENG-321-PROJECT/pull/5)–[#8](https://github.com/K1llly/SENG-321-PROJECT/pull/8) |
| Sprint 2 | SRS + backlog refinement (US-01…US-07), NFR, quality measures, Figma UI/UX, C4/UML architecture | [Release sprint-2](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-2) · Issues [#11](https://github.com/K1llly/SENG-321-PROJECT/issues/11)–[#17](https://github.com/K1llly/SENG-321-PROJECT/issues/17) · PRs [#19](https://github.com/K1llly/SENG-321-PROJECT/pull/19), [#20](https://github.com/K1llly/SENG-321-PROJECT/pull/20), [#24](https://github.com/K1llly/SENG-321-PROJECT/pull/24), [#25](https://github.com/K1llly/SENG-321-PROJECT/pull/25), [#26](https://github.com/K1llly/SENG-321-PROJECT/pull/26), [#27](https://github.com/K1llly/SENG-321-PROJECT/pull/27) |
| Sprint 3 | Working MVP (API + React SPA): auth/RBAC, classes & capacity, attendance, grading + report card, setup wizard; CI pipeline and ≥ 50 % unit-test coverage | [Release sprint-3](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/sprint-3) · Issues [#36](https://github.com/K1llly/SENG-321-PROJECT/issues/36)–[#40](https://github.com/K1llly/SENG-321-PROJECT/issues/40) · PRs [#41](https://github.com/K1llly/SENG-321-PROJECT/pull/41)–[#53](https://github.com/K1llly/SENG-321-PROJECT/pull/53)
| Sprint 4 | Final product: US-05 hybrid scheduling, US-07 mock exams, one-command Docker, integration + E2E tests, SonarQube | [Release v1.0.0](https://github.com/K1llly/SENG-321-PROJECT/releases/tag/v1.0.0) · Issues [#65](https://github.com/K1llly/SENG-321-PROJECT/issues/65)–[#76](https://github.com/K1llly/SENG-321-PROJECT/issues/76) · PRs [#77](https://github.com/K1llly/SENG-321-PROJECT/pull/77)–[#88](https://github.com/K1llly/SENG-321-PROJECT/pull/88) |

---

## 1. Alperen Gökay Göktaş (s220201040)

* **GitHub Username:** [@K1llly](https://github.com/K1llly)
* **Role:** Product Owner & Requirements Engineer

**Sprint 1**
* Created the Project Proposal, System Vision & Boundary document and the RACI matrix.
* Defined the Git-Flow strategy and branch protection rules for `main` and `develop`.
* Created the initial Product Backlog (US-01 … US-04) on GitHub Issues and Jira, and assigned the issues.
* Links: issues [#9](https://github.com/K1llly/SENG-321-PROJECT/issues/9), [#2](https://github.com/K1llly/SENG-321-PROJECT/issues/2), [#3](https://github.com/K1llly/SENG-321-PROJECT/issues/3), [#4](https://github.com/K1llly/SENG-321-PROJECT/issues/4) · PRs [#6](https://github.com/K1llly/SENG-321-PROJECT/pull/6), [#10](https://github.com/K1llly/SENG-321-PROJECT/pull/10)

**Sprint 2**
* Authored the Software Requirements Specification: 31 numbered functional requirements across seven modules, domain rules, institution-type menu matrix, traceability matrix and scope phasing ([`docs/Sprint-2/srs`](docs/Sprint-2/srs)).
* Refined the backlog: user stories US-01 … US-07 with 42 acceptance criteria (SRS §4) and effort estimates.
* Owned the scope lock and the US-05 … US-07 decisions; reviewed the Figma prototypes (v1 → v2) and resolved the exam-weight ownership question.
* Links: issue [#12](https://github.com/K1llly/SENG-321-PROJECT/issues/12) · PRs [#25](https://github.com/K1llly/SENG-321-PROJECT/pull/25), [#27](https://github.com/K1llly/SENG-321-PROJECT/pull/27)

**Sprint 3**
* Owned the MVP scope and the acceptance verification of US-01, US-02, US-03, US-04 and US-06: the end-to-end API smoke test (login/RBAC → preset → class/capacity → exam weights → grades → make-up → report card → attendance) passes on a clean database (20/20 checks).
* Reviewed and merged the Sprint 3 pull requests and kept the delivered scope aligned with the SRS acceptance criteria.
* Delivered the demo/submission tooling: Swagger UI at `/api-docs`, the 5-minute demo script ([`docs/Sprint-3/Demo_Script.md`](docs/Sprint-3/Demo_Script.md)), the UI acceptance evidence and the `v0.1.0-mvp` release package ([#55](https://github.com/K1llly/SENG-321-PROJECT/issues/55)).
* Links: issues [#40](https://github.com/K1llly/SENG-321-PROJECT/issues/40), [#55](https://github.com/K1llly/SENG-321-PROJECT/issues/55) · Jira `SCRUM-32`, `SCRUM-36`

**Sprint 4**
* Verified the final product against US-01 … US-07 on the live deployment: **33 end-to-end checks** (core flows, scheduling, mock exams) in [`docs/Sprint-4/Acceptance_Evidence.md`](docs/Sprint-4/Acceptance_Evidence.md), on a freshly migrated and seeded Neon database.
* Prepared the demo data state used for the live demo (manager/teacher/student, 9-A/Matematik, 40/60 weights, 80/60 grades + make-up 90, attendance, availability, published schedule, mock exam template/session/result).
* Reviewed the final PRs and assembled the final submission package.
* Links: issue [#75](https://github.com/K1llly/SENG-321-PROJECT/issues/75) · Jira `SCRUM-48`


## 2. Yağmur Deniz Biçer (s230201051)

* **GitHub Username:** [@yagmurdbicer-a11y](https://github.com/yagmurdbicer-a11y)
* **Role:** Scrum Master & Agile Process Coach

**Sprint 1**
* Managed the Sprint 1 timeline and coordinated team communication.
* Monitored Git-Flow compliance and assisted with the documentation workflow.
* Links: PR [#10](https://github.com/K1llly/SENG-321-PROJECT/pull/10)

**Sprint 2**
* Set up and maintained the Sprint 2 Jira structure: Epic `SCRUM-11` with `S2-01` … `S2-07`, including the sub-tasks of the new modules, and kept GitHub Issues mapped to the Jira cards.
* Tracked the sprint board and blockers up to the 24 November deadline.
* Owns the sprint evidence verification, the `sprint-2` release/tag and the Teams submission package.
* Links: issues [#11](https://github.com/K1llly/SENG-321-PROJECT/issues/11), [#17](https://github.com/K1llly/SENG-321-PROJECT/issues/17) · Jira `SCRUM-12`, `SCRUM-18`

**Sprint 3**
* Set up the Sprint 3 board: Epic `SCRUM-22` with the cards `S3-01` … `S3-11`, their owners and story points, and mapped every card to its GitHub issue.
* Tracked the board and the blockers up to the 14 December deadline; owns the evidence package, the `sprint-3` release/tag and the Teams submission.
* Links: issues [#36](https://github.com/K1llly/SENG-321-PROJECT/issues/36), [#39](https://github.com/K1llly/SENG-321-PROJECT/issues/39) · Jira `SCRUM-23`, `SCRUM-33`

**Sprint 4**
* Set up and tracked the Sprint 4 board: Epic `SCRUM-37` with cards `S4-01` … `S4-12`, owners and story points, mapped to the GitHub issues (#65–#76).
* Owned the final evidence verification, the `v1.0.0` release/tag and the Teams final package.
* Links: issue [#65](https://github.com/K1llly/SENG-321-PROJECT/issues/65) · Jira `SCRUM-38`, `SCRUM-49`


## 3. Berkay Kervan (s230204007)

* **GitHub Username:** [@roylisdead](https://github.com/roylisdead)
* **Role:** Lead Software Architect & Technical Lead

**Sprint 1**
* Designed the core API architecture and the system boundary diagram.
* Initialized the OpenAPI contract and co-authored the US-02 / US-04 endpoints.
* Links: issues [#2](https://github.com/K1llly/SENG-321-PROJECT/issues/2), [#4](https://github.com/K1llly/SENG-321-PROJECT/issues/4) · PR [#5](https://github.com/K1llly/SENG-321-PROJECT/pull/5)

**Sprint 2**
* Authored the architecture documentation: C4 context/container/component models, UML use-case, class and sequence diagrams (authentication, report card), key domain invariants and ADR-01 … ADR-04 ([`docs/Sprint-2/architecture`](docs/Sprint-2/architecture)).
* Published the SRS and PDF on the Product Owner's behalf and kept the class diagram aligned with the API roles.
* Links: issue [#13](https://github.com/K1llly/SENG-321-PROJECT/issues/13) · PRs [#24](https://github.com/K1llly/SENG-321-PROJECT/pull/24), [#25](https://github.com/K1llly/SENG-321-PROJECT/pull/25)

**Sprint 3**
* Bootstrapped the TypeScript + Express + Prisma backend and extended the OpenAPI contract for the MVP ([#41](https://github.com/K1llly/SENG-321-PROJECT/pull/41)).
* Implemented classes, capacity and assignments with an atomic capacity check (US-02, [#42](https://github.com/K1llly/SENG-321-PROJECT/pull/42)) and the grading engine with teacher-owned weights, grade entry, make-up override and per-course report cards (US-03/US-04, [#44](https://github.com/K1llly/SENG-321-PROJECT/pull/44)).
* Wrote the Sprint 3 implementation notes and the architecture update ([#45](https://github.com/K1llly/SENG-321-PROJECT/pull/45), restored in [#53](https://github.com/K1llly/SENG-321-PROJECT/pull/53)).
* Delivered the React MVP frontend (S3-12, [#54](https://github.com/K1llly/SENG-321-PROJECT/issues/54)) from his own account: `web/` with login, manager dashboard/classes/users/setup, teacher classes/weights/grades/attendance, student report card and attendance, the greyed placeholder menus for the final-sprint modules, and the CI `web` job ([#59](https://github.com/K1llly/SENG-321-PROJECT/pull/59)).
* Links: issues [#2](https://github.com/K1llly/SENG-321-PROJECT/issues/2), [#3](https://github.com/K1llly/SENG-321-PROJECT/issues/3), [#4](https://github.com/K1llly/SENG-321-PROJECT/issues/4), [#54](https://github.com/K1llly/SENG-321-PROJECT/issues/54)

**Sprint 4**
* Implemented **US-05 hybrid scheduling** end to end: teacher availability, manual pinning, conflict-free Auto-Fill with unplaced reporting, publish flow and the manager planner / teacher availability screens ([#82](https://github.com/K1llly/SENG-321-PROJECT/pull/82)).
* Implemented the **US-07 mock exam UI** for manager, teacher and student, including the template editor, session form, result entry with partial/blank handling and the student net report ([#86](https://github.com/K1llly/SENG-321-PROJECT/pull/86)).
* Links: issues [#66](https://github.com/K1llly/SENG-321-PROJECT/issues/66), [#67](https://github.com/K1llly/SENG-321-PROJECT/issues/67), [#69](https://github.com/K1llly/SENG-321-PROJECT/issues/69)


## 4. Muhammed Ökmen (s260204316)

* **GitHub Username:** [@okmen1306](https://github.com/okmen1306)
* **Role:** Implementation & Integration Engineer

**Sprint 1**
* Built the repository file structure and the Markdown documentation.
* Wrote the OpenAPI endpoints for US-01 (authentication) and US-03.
* Links: issues [#9](https://github.com/K1llly/SENG-321-PROJECT/issues/9), [#2](https://github.com/K1llly/SENG-321-PROJECT/issues/2), [#3](https://github.com/K1llly/SENG-321-PROJECT/issues/3) · PRs [#6](https://github.com/K1llly/SENG-321-PROJECT/pull/6), [#7](https://github.com/K1llly/SENG-321-PROJECT/pull/7)

**Sprint 2**
* Produced the Figma UI/UX prototypes: 15 screens (login, manager users/classes/teacher assignment/timetable, teacher classes/exams/grades/attendance, student timetable/results/report card), the role-based user-flow diagram, the design tokens and the reusable component library; reworked the prototype after the Product Owner review (v2).
* Links: issue [#14](https://github.com/K1llly/SENG-321-PROJECT/issues/14) · PR [#20](https://github.com/K1llly/SENG-321-PROJECT/pull/20) · [Figma design](https://www.figma.com/design/owRoLeG6SQryYmi6nz5RNy)

**Sprint 3**
* Implemented JWT authentication and RBAC: `POST /auth/login`, `GET /auth/me` and manager-only `GET/POST /users` ([#50](https://github.com/K1llly/SENG-321-PROJECT/pull/50)).
* Implemented the attendance module with `EXCUSED` status, role-scoped reads and unexcused/excused counters ([#51](https://github.com/K1llly/SENG-321-PROJECT/pull/51)).
* Implemented the setup wizard core with MEB, university and course presets ([#52](https://github.com/K1llly/SENG-321-PROJECT/pull/52)).
* Links: issues [#9](https://github.com/K1llly/SENG-321-PROJECT/issues/9), [#22](https://github.com/K1llly/SENG-321-PROJECT/issues/22)

**Sprint 4**
* Implemented the **US-07 mock exam API**: templates and sections, sessions, result entry, automatic blank/net calculation, K-12 grade-impact lock and per-student result scoping ([#77](https://github.com/K1llly/SENG-321-PROJECT/pull/77)).
* Delivered the mobile-responsive web layout, student names in teacher grade entry/attendance and the richer high-school/university setup presets ([#62](https://github.com/K1llly/SENG-321-PROJECT/pull/62), [#63](https://github.com/K1llly/SENG-321-PROJECT/pull/63), [#64](https://github.com/K1llly/SENG-321-PROJECT/pull/64)).
* Links: issue [#68](https://github.com/K1llly/SENG-321-PROJECT/issues/68)


## 5. Reyhan Çetin (s230201056)

* **GitHub Username:** [@reyhancetine-star](https://github.com/reyhancetine-star)
* **Role:** DevOps & CI/CD Infrastructure Engineer

**Sprint 1**
* Prepared the DevOps infrastructure plan and merged the `develop` branch into `main` (PR [#8](https://github.com/K1llly/SENG-321-PROJECT/pull/8)).

**Sprint 2**
* Authored the Non-Functional Requirements specification: performance (`p95 < 300 ms`, `p99 < 800 ms`, 100 req/s), security (JWT lifecycle, bcrypt cost ≥ 10, RBAC), concurrency/data integrity, portability and environment parity (NFR-01 … NFR-09).
* Links: issue [#15](https://github.com/K1llly/SENG-321-PROJECT/issues/15) · PR [#26](https://github.com/K1llly/SENG-321-PROJECT/pull/26) · [`docs/Sprint-2/NFR_Specification.md`](docs/Sprint-2/NFR_Specification.md)

**Sprint 3**
* Created the GitHub Actions CI workflow (install, Prisma generate, lint, build, unit tests with coverage) ([#47](https://github.com/K1llly/SENG-321-PROJECT/pull/47)).
* Added the PostgreSQL `docker-compose.yml` and the `.env.example` template for local and CI-friendly setup ([#48](https://github.com/K1llly/SENG-321-PROJECT/pull/48)).
* Links: PRs [#47](https://github.com/K1llly/SENG-321-PROJECT/pull/47), [#48](https://github.com/K1llly/SENG-321-PROJECT/pull/48)

**Sprint 4**
* Built the **one-command Docker deployment**: multi-stage `Dockerfile` for the API, `web/Dockerfile` (React build + Nginx), and a `docker-compose.yml` with PostgreSQL, API and web plus automatic migrations and idempotent seed ([#84](https://github.com/K1llly/SENG-321-PROJECT/pull/84)); wrote `docs/Sprint-4/Docker_Run_Guide.md`.
* Added the **integration test suite** against a real PostgreSQL, its own CI job and the test report ([#83](https://github.com/K1llly/SENG-321-PROJECT/pull/83)).
* Links: issues [#70](https://github.com/K1llly/SENG-321-PROJECT/issues/70), [#71](https://github.com/K1llly/SENG-321-PROJECT/issues/71)


## 6. Serhat Eroğlu (s260201311)

* **GitHub Username:** [@serhat-eroglu](https://github.com/serhat-eroglu)
* **Role:** Quality Assurance & Test Automation Engineer

**Sprint 1**
* Verified the Sprint 1 evidence and reviewed/approved the Sprint 1 pull requests ([#5](https://github.com/K1llly/SENG-321-PROJECT/pull/5), [#6](https://github.com/K1llly/SENG-321-PROJECT/pull/6), [#7](https://github.com/K1llly/SENG-321-PROJECT/pull/7)).

**Sprint 2**
* Authored the Quality Measures & Verification Plan: QM-01 … QM-16 (unit coverage ≥ 50 %, ≥ 80 % on grading logic, SonarQube quality gate, OpenAPI 3.1 validation, peer-review rules), the priority test targets per user story and the rollout by sprint.
* Performed the formal review of the Sprint 2 pull requests and reported the missing user-story acceptance criteria on PR [#25](https://github.com/K1llly/SENG-321-PROJECT/pull/25).
* Links: issue [#16](https://github.com/K1llly/SENG-321-PROJECT/issues/16) · PR [#19](https://github.com/K1llly/SENG-321-PROJECT/pull/19) · [`docs/Sprint-2/Quality_Measures_Specification.md`](docs/Sprint-2/Quality_Measures_Specification.md)

**Sprint 3**
* Set up the Vitest test infrastructure and enforced the coverage gates in `vitest.config.mts` (50 % overall, 80 % on the grading modules) ([#43](https://github.com/K1llly/SENG-321-PROJECT/pull/43)).
* Ran the tests with coverage in CI and published the coverage artifact ([#49](https://github.com/K1llly/SENG-321-PROJECT/pull/49)); wrote the middleware and class API tests and reviewed the Sprint 3 PRs (#50–#52).
* Links: PRs [#43](https://github.com/K1llly/SENG-321-PROJECT/pull/43), [#49](https://github.com/K1llly/SENG-321-PROJECT/pull/49)

**Sprint 4**
* Built the **Playwright E2E suite** and its CI job: **83 of the 87 tests** covering login/RBAC, grade entry and report card, scheduling and mock exams (the 4 mock-exam screen tests were added by Berkay in #86) ([#79](https://github.com/K1llly/SENG-321-PROJECT/pull/79), [#85](https://github.com/K1llly/SENG-321-PROJECT/pull/85), [#88](https://github.com/K1llly/SENG-321-PROJECT/pull/88)); wrote [`docs/Sprint-4/E2E_Test_Report.md`](docs/Sprint-4/E2E_Test_Report.md).
* Reviewed the Sprint 4 PRs (#62–#64, #77, #82, #83, #86, #87).
* Set up **SonarQube static analysis** in CI (temporary server, quality gate, artifact), fixed the critical findings, and produced the quality-gate and technical-debt reports ([#78](https://github.com/K1llly/SENG-321-PROJECT/pull/78), [#81](https://github.com/K1llly/SENG-321-PROJECT/pull/81)); added the mock exam API tests ([#80](https://github.com/K1llly/SENG-321-PROJECT/pull/80)).
* Links: issues [#72](https://github.com/K1llly/SENG-321-PROJECT/issues/72), [#73](https://github.com/K1llly/SENG-321-PROJECT/issues/73), [#74](https://github.com/K1llly/SENG-321-PROJECT/issues/74)

