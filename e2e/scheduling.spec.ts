import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  ApiUser,
  DAYS,
  MANAGER,
  clearTimetable,
  createClassroom,
  lesson,
  onlyFreeAt,
  type Classroom,
  type Day,
  type Timetable
} from "./support/api";
import { card, expectMessage, pageTitle, signIn } from "./support/ui";

// The timetable has a row per period and a column per day.
function timetableCell(page: Page, day: Day, period: number): Locator {
  return card(page, "Weekly schedule")
    .getByRole("row")
    .nth(period)
    .getByRole("cell")
    .nth(DAYS.indexOf(day) + 1);
}

function lessonsOf(page: Page, room: Classroom): Locator {
  return card(page, "Weekly schedule").getByText(room.courseName, { exact: true });
}

async function openTimetable(page: Page, username: string): Promise<void> {
  await signIn(page, username);
  await page.getByRole("link", { name: "Timetable" }).click();
  await expect(pageTitle(page, "Timetable")).toBeVisible();
}

async function autoFill(page: Page, room: Classroom, weeklyHours: number): Promise<void> {
  const settings = card(page, "Auto-fill settings");
  await settings
    .locator("div")
    .filter({ hasText: `${room.className} - ${room.courseName}` })
    .last()
    .getByLabel("Weekly hours")
    .fill(String(weeklyHours));
  const button = settings.getByRole("button", { name: "Auto-fill schedule" });
  const filled = page.waitForResponse((response) => response.url().endsWith("/schedule/auto-fill"));
  await button.click();
  expect((await filled).status()).toBe(200);
  // The button is back when the new timetable is on the page.
  await expect(button).toBeEnabled();
}

async function placeLesson(
  page: Page,
  room: Classroom,
  place: { day: string; period: string; pinned?: boolean },
  message = "Slot placed in the draft timetable."
): Promise<void> {
  const form = card(page, "Manual placement");
  await form.getByLabel("Course").selectOption({ label: `${room.className} - ${room.courseName}` });
  await form.getByLabel("Day").selectOption({ label: place.day });
  await form.getByLabel("Period").selectOption(place.period);
  await form.getByLabel("Pin this slot (hard lock)").setChecked(place.pinned ?? false);
  const answered = page.waitForResponse((response) => response.url().endsWith("/schedule/slots"));
  await form.getByRole("button", { name: "Place slot" }).click();
  await answered;
  await expect(form.getByRole("button", { name: "Place slot" })).toBeEnabled();
  await expectMessage(page, message);
}

test.describe("Scheduling flow (US-05)", () => {
  let manager: ApiUser;
  let teacher: ApiUser;
  let room: Classroom;

  test.beforeEach(async ({ request }) => {
    manager = await ApiUser.login(request, MANAGER.username);
    await clearTimetable(manager);
    room = await createClassroom(manager);
    teacher = await ApiUser.login(request, room.teacher.username);
  });

  test("US-05 a teacher's unavailable period is saved, shown to the manager and avoided by auto-fill", async ({
    page
  }) => {
    // Free on Wednesday in periods 3, 4 and 5 only; then period 3 is closed on the page.
    await teacher.must(
      "PUT",
      "/teachers/me/availability",
      onlyFreeAt([lesson("WEDNESDAY", 3), lesson("WEDNESDAY", 4), lesson("WEDNESDAY", 5)])
    );
    await signIn(page, room.teacher.username);
    await page.getByRole("link", { name: "Availability" }).click();
    const period = page.getByTitle("Wednesday 09:30-10:15");
    await expect(period).toHaveText("Available");
    await period.click();
    await expect(period).toHaveText("Prefer not");
    await period.click();
    await expect(period).toHaveText("Unavailable");
    await page.getByRole("button", { name: "Save availability" }).click();
    await expectMessage(page, "Availability saved.");

    await page.reload();
    await expect(period).toHaveText("Unavailable");
    await expect(page.getByTitle("Wednesday 10:15-11:00")).toHaveText("Available");
    await page.getByRole("button", { name: "Log out" }).click();

    await openTimetable(page, MANAGER.username);
    const availability = card(page, "Teacher availability");
    await availability.getByLabel("Teacher").selectOption({ label: room.teacher.fullName });
    const wednesday = availability.getByRole("row").nth(3).getByRole("cell");
    await expect(wednesday).toHaveText([
      "Wed",
      "Unavailable",
      "Unavailable",
      "Unavailable",
      "Available",
      "Available",
      "Unavailable",
      "Unavailable",
      "Unavailable"
    ]);

    // Two hours fit only in the two periods that are left.
    await autoFill(page, room, 2);
    await expect(timetableCell(page, "WEDNESDAY", 4)).toContainText(room.courseName);
    await expect(timetableCell(page, "WEDNESDAY", 5)).toContainText(room.courseName);
    await expect(lessonsOf(page, room)).toHaveCount(2);
  });

  test("US-05 auto-fill keeps pinned lessons and only adds the missing hours", async ({ page }) => {
    await openTimetable(page, MANAGER.username);
    await placeLesson(page, room, { day: "Tuesday", period: "6", pinned: true });
    const pinned = timetableCell(page, "TUESDAY", 6);
    await expect(pinned).toContainText("Pinned");

    // Filling it twice must not add the pinned hour again.
    for (let round = 0; round < 2; round += 1) {
      await autoFill(page, room, 3);
      await expect(lessonsOf(page, room)).toHaveCount(3);
      await expect(pinned).toContainText(room.courseName);
    }

    await pinned.getByRole("button", { name: "Unpin" }).click();
    await expect(pinned.getByText("Pinned", { exact: true })).toHaveCount(0);
    await pinned.getByRole("button", { name: "Delete" }).click();
    await expectMessage(page, "Slot removed from the draft timetable.");
    await expect(lessonsOf(page, room)).toHaveCount(2);
  });

  test("US-05 a lesson that does not fit is reported with its reason", async ({ page }) => {
    await teacher.must("PUT", "/teachers/me/availability", onlyFreeAt([]));

    await openTimetable(page, MANAGER.username);
    await autoFill(page, room, 2);

    const unplaced = card(page, "Unplaced blocks").getByRole("listitem").filter({ hasText: room.courseName });
    await expect(unplaced).toContainText("(2h)");
    await expect(unplaced).toContainText(/teacher/i);
    await expect(lessonsOf(page, room)).toHaveCount(0);
  });

  test("US-05 a double booking and an unavailable period are refused", async ({ page }) => {
    const other = await createClassroom(manager);
    await manager.must("POST", `/classes/${other.classId}/teachers`, {
      courseId: other.courseId,
      teacherId: room.teacher.id
    });
    await teacher.must(
      "PUT",
      "/teachers/me/availability",
      onlyFreeAt([lesson("MONDAY", 1), lesson("MONDAY", 2)])
    );

    await openTimetable(page, MANAGER.username);
    await placeLesson(page, room, { day: "Monday", period: "1" });

    const conflict = "Slot conflicts with the existing schedule";
    // The same teacher in another class at the same time.
    await placeLesson(page, other, { day: "Monday", period: "1" }, conflict);
    // A period in which the teacher is unavailable.
    await placeLesson(page, room, { day: "Friday", period: "1" }, conflict);

    await expect(lessonsOf(page, other)).toHaveCount(0);
    await expect(lessonsOf(page, room)).toHaveCount(1);
  });

  test("US-05 teachers and students see their own lessons only after publishing", async ({
    page,
    browser
  }) => {
    const other = await createClassroom(manager);
    await manager.must("POST", "/schedule/slots", { courseId: other.courseId, ...lesson("MONDAY", 2) });

    await openTimetable(page, MANAGER.username);
    await placeLesson(page, room, { day: "Monday", period: "2" });

    const viewers: Page[] = [];
    for (const { username } of [room.teacher, room.student]) {
      const viewer = await (await browser.newContext()).newPage();
      await openTimetable(viewer, username);
      await expect(viewer.getByText("The timetable is still a draft.")).toBeVisible();
      viewers.push(viewer);
    }

    await page.getByRole("button", { name: "Publish timetable" }).click();
    await expectMessage(page, "Timetable published");
    await expect(card(page, "Weekly schedule").getByText("Published", { exact: true })).toBeVisible();
    for (const viewer of viewers) {
      await viewer.reload();
      await expect(timetableCell(viewer, "MONDAY", 2)).toContainText(room.courseName);
      await expect(lessonsOf(viewer, other)).toHaveCount(0);
      await expect(viewer.getByRole("button", { name: /^(Pin|Delete|Publish timetable)$/ })).toHaveCount(0);
    }

    // A later change turns the timetable into a draft again.
    await placeLesson(page, room, { day: "Tuesday", period: "2" });
    for (const viewer of viewers) {
      await viewer.reload();
      await expect(viewer.getByText("The timetable is still a draft.")).toBeVisible();
      await viewer.context().close();
    }
  });

  test("US-05 a double-booked timetable cannot be published", async () => {
    const other = await createClassroom(manager);
    for (const { courseId } of [room, other]) {
      await manager.must("POST", "/schedule/slots", { courseId, ...lesson("THURSDAY", 1) });
    }
    // The conflict appears after the lessons were placed.
    await manager.must("POST", `/classes/${other.classId}/teachers`, {
      courseId: other.courseId,
      teacherId: room.teacher.id
    });

    const response = await manager.send("POST", "/schedule/publish");
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ code: "SCHEDULE_CONFLICT" });
    expect((await manager.must<Timetable>("GET", "/schedule")).status).toBe("DRAFT");
  });
});
