import { expect, test } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createClassroom,
  saveOrganization,
  type Classroom
} from "./support/api";
import { card, expectMessage, pageTitle, signIn, stat } from "./support/ui";

test.describe("Student flow", () => {
  let room: Classroom;
  let teacher: ApiUser;

  test.beforeEach(async ({ request }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    await saveOrganization(manager, { passingScore: 50, absenceThreshold: 1 });
    room = await createClassroom(manager);
    teacher = await ApiUser.login(request, room.teacher.username);
  });

  test("US-04 the report card changes from failed to passed after a make-up", async ({ page }) => {
    const grade = (examType: string, score: number, isMakeUp = false) =>
      teacher.must("POST", `/students/${room.student.id}/grades`, {
        courseId: room.courseId,
        examType,
        score,
        isMakeUp
      });
    await teacher.must("PUT", `/courses/${room.courseId}/exam-config`, {
      weights: [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ]
    });
    await grade("MIDTERM", 40);
    await grade("FINAL", 30);

    await signIn(page, room.student.username);
    const course = page.getByRole("row", { name: room.courseName });
    await expect(course).toContainText("34.00");
    await expect(course).toContainText("FAILED");

    await grade("FINAL", 80, true);
    await page.getByRole("button", { name: "Finalized" }).click();
    await expect(course).toContainText("64.00");
    await expect(course).toContainText("PASSED");
    await expect(stat(page, "Overall average")).toHaveText("64.00");
    await expect(stat(page, "Status")).toHaveText("PASSED");
  });

  test("US-04 the Grade Weights page lists only the student's enrolled courses", async ({ page, request }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    const otherRoom = await createClassroom(manager);
    await teacher.must("PUT", `/courses/${room.courseId}/exam-config`, {
      weights: [
        { examType: "MIDTERM", weightPercentage: 40 },
        { examType: "FINAL", weightPercentage: 60 }
      ]
    });

    await signIn(page, room.student.username);
    const link = page.getByRole("link", { name: "Grade Weights", exact: true });
    await expect(link).toBeVisible();
    await link.click();
    await expect(pageTitle(page, "Grade Weights")).toBeVisible();

    const policies = card(page, /Course weight policies/);
    await expect(policies.locator("tbody tr")).toHaveCount(1);
    const enrolled = policies.getByRole("row", { name: room.courseName });
    await expect(enrolled).toContainText("MIDTERM 40% / FINAL 60%");
    await expect(policies.getByRole("row", { name: otherRoom.courseName })).toHaveCount(0);
  });

  test("US-03 the attendance page counts each status and warns over the limit", async ({ page }) => {
    const days = { "2026-12-01": "PRESENT", "2026-12-02": "ABSENT", "2026-12-03": "LATE", "2026-12-04": "EXCUSED" };
    const record = (date: string, status: string) =>
      teacher.must("POST", `/classes/${room.classId}/attendance`, {
        date,
        records: [{ studentId: room.student.id, status }]
      });
    for (const [date, status] of Object.entries(days)) {
      await record(date, status);
    }

    await signIn(page, room.student.username);
    await page.getByRole("link", { name: "Attendance", exact: true }).click();
    await expect(pageTitle(page, "Attendance")).toBeVisible();
    for (const label of ["Present", "Absent", "Late", "Excused"]) {
      await expect(stat(page, label)).toHaveText("1");
    }
    await expect(card(page, "Records").getByRole("row", { name: "2026-12-02" })).toContainText("ABSENT");
    // One absence equals the limit, so there is no warning yet.
    await expect(page.getByText("The absence limit has been exceeded.")).toBeHidden();

    await record("2026-12-05", "ABSENT");
    await page.reload();
    await expect(stat(page, "Absent")).toHaveText("2");
    await expectMessage(page, "The absence limit has been exceeded.");
  });
});
