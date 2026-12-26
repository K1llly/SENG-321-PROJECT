# Mock Exam UI (US-07 / S4-05)

**Cards:** S4-05 (#69) · **API:** `PR #77` (`/mock-exams/*`, `/students/{studentId}/mock-exam-results`)

## Screens

| Role | Route | Screen |
| :--- | :--- | :--- |
| Manager | `/dashboard/mock-exams` | Reusable template editor, session creator, template/session lists and session result review |
| Teacher | `/dashboard/mock-results` | Sessions of assigned classes, student result table and correct/wrong entry with live blank/net preview |
| Student | `/dashboard/mock-exams` | Own mock exam results, section answers and total net per session |

Mock exam menu placeholders were removed for all three roles; the routes are reachable from the sidebar.

## Behaviour

- **Templates:** manager creates/edits/deletes templates (name, description, wrong penalty 0/3/4, subject sections with question counts). Templates used by a session are marked `In use` and cannot be edited or deleted.
- **Sessions:** manager opens a session from a saved template for a class, with title, exam date and optional `affectsFinalGrade`. The policy endpoint disables the final-grade checkbox and explains why for schools/universities.
- **Results:** the class's teacher enters correct/wrong counts per student; blank and net are calculated automatically, and the API rejects counts exceeding the question count.
- **Student:** read-only list of sessions and results; only the logged-in student's rows are returned by the API.

## Screenshots

- Manager mock exam screen: [`screens/mock-exams/01-manager-mock-exams.jpg`](screens/mock-exams/01-manager-mock-exams.jpg)
- Teacher result entry: [`screens/mock-exams/02-teacher-mock-results.jpg`](screens/mock-exams/02-teacher-mock-results.jpg)
- Student results view: [`screens/mock-exams/03-student-mock-exams.jpg`](screens/mock-exams/03-student-mock-exams.jpg)

## E2E

`e2e/mock-exam-ui.spec.ts` covers the full UI flow: manager creates a template and session, teacher enters results, and the student sees only their own net score.
