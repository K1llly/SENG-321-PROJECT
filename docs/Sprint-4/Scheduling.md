# US-05 Hybrid Scheduling — Implementation Notes

**Sprint:** 4 · **Cards:** S4-02 (API), S4-03 (UI) · **Jira:** SCRUM-39, SCRUM-40

## What was added

- `src/modules/scheduling/` — scheduling module (grid, pure solver, Zod schemas, service, controller, routes).
- `SchedulePlan` + `ScheduleStatus` (`DRAFT` / `PUBLISHED`) and `ScheduleSlot.planId` (migration `20261222000000_schedule_plan`).
- OpenAPI 3.1 paths for `/schedule`, `/schedule/auto-fill`, `/schedule/publish`, `/schedule/slots`, `/schedule/slots/{slotId}/pin`, `/schedule/slots/{slotId}` and teacher availability endpoints.
- React pages `TimetablePage` (all roles) and `AvailabilityPage` (teacher), wired to the new API; menu placeholders for Timetable and Availability were removed.

## Schedule grid

The MVP uses a fixed 5-day x 8-period grid (Monday-Friday):

| Period | Time |
| :--- | :--- |
| 1 | 08:00-08:45 |
| 2 | 08:45-09:30 |
| 3 | 09:30-10:15 |
| 4 | 10:15-11:00 |
| 5 | 11:00-11:45 |
| 6 | 11:45-12:30 |
| 7 | 12:30-13:15 |
| 8 | 13:15-14:00 |

Times are stored in the existing `TeacherAvailability` and `ScheduleSlot` string columns; the API validates that values match one of these periods.

## API behavior

- **Availability:** `GET/PUT /teachers/me/availability` (TEACHER) and `GET/PUT /teachers/{teacherId}/availability` (MANAGER; same teacher may read own).
- **Manual placement:** `POST /schedule/slots` checks class, teacher, room and unavailable-period conflicts; a conflict returns `409 SCHEDULE_CONFLICT`. Concurrent slot requests are serialized with a PostgreSQL advisory transaction lock.
- **Pinning:** `PATCH /schedule/slots/{slotId}/pin`; pinned slots are hard locks preserved by auto-fill. Pinned hours are subtracted from the course's weekly hours before auto-fill, and a new block never lands on the same day as a pinned slot of the same course.
- **Auto-fill:** `POST /schedule/auto-fill` accepts optional per-course `weeklyHours` / `blocks`; the solver uses DFS backtracking and returns unplaced blocks with a reason (`INSUFFICIENT_TEACHER_AVAILABILITY`, `NO_CONTIGUOUS_FREE_SLOT`, `INVALID_BLOCK`) instead of failing.
- **Publish:** `POST /schedule/publish` re-checks the plan for class, teacher and room conflicts before marking it `PUBLISHED`. Managers see draft slots; teachers and students only see published slots scoped to their courses / enrolled classes.
- **Role scoping:** teacher schedule = courses assigned through `CourseTeacher`; student schedule = classes with an `Enrollment`; any mutation resets the plan to `DRAFT`.

## UI flow

1. **Teacher:** `Availability` cycles each cell between Available / Prefer not / Unavailable and saves (40 slots).
2. **Manager:** `Timetable` shows weekly hours per course, runs auto-fill, adds manual slots (with optional pin), pins/unpins or deletes slots, reviews unplaced blocks, views the selected teacher's availability grid, and publishes.
3. **Teacher/Student:** `Timetable` is read-only and shows only the published schedule.

## Tests

- `tests/scheduling.scheduler.test.ts` — solver, conflicts, pinned slots, block distribution, validation.
- `tests/scheduling.validation.test.ts` — Zod request validation.
- `tests/scheduling.service.test.ts` — availability, auto-fill, manual slot conflicts, pin/delete/publish, role scoping.
- `tests/scheduling.routes.test.ts` — HTTP status codes and RBAC.
- `tests/integration/scheduling.integration.test.ts` — real-PostgreSQL integration (gated by `RUN_INTEGRATION=1`).
