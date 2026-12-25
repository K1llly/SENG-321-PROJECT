import { expect, test, type Page } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createClassroom,
  saveOrganization,
  type Classroom
} from "./support/api";
import { card, expectMessage, pageTitle, signIn } from "./support/ui";

test.describe("Teacher flow", () => {
  let room: Classroom;

  test.beforeEach(async ({ page, request }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    await saveOrganization(manager, { passingScore: 50, absenceThreshold: 10 });
    room = await createClassroom(manager);

    await signIn(page, room.teacher.username);
    await card(page, room.className).getByRole("button", { name: "Open" }).click();
    await expect(pageTitle(page, room.courseName)).toBeVisible();
  });

  async function saveWeights(page: Page, midterm: string, final: string): Promise<void> {
    const form = card(page, "Exam weights");
    await form.getByLabel("Weight %").nth(0).fill(midterm);
    await form.getByLabel("Weight %").nth(1).fill(final);
    await form.getByRole("button", { name: "Save weights" }).click();
  }

  async function saveGrade(page: Page, examType: "MIDTERM" | "FINAL" | "MAKEUP", score: string): Promise<void> {
    const form = card(page, "Grade entry");
    await form.getByLabel("Student").selectOption({ label: room.student.fullName });
    await form.getByLabel("Make-up (FINAL)").setChecked(examType === "MAKEUP");
    if (examType !== "MAKEUP") {
      await form.getByLabel("Exam type").selectOption(examType);
    }
    await form.getByLabel("Score").fill(score);

    const saved = page.waitForResponse((response) => response.url().endsWith("/grades"));
    await form.getByRole("button", { name: "Save grade" }).click();
    // A make-up is stored next to the final, not over it.
    expect(await (await saved).json()).toMatchObject({ isMakeUp: examType === "MAKEUP" });
    await expectMessage(page, "Grade saved.");
  }

  test("US-04 exam weights must add up to 100%", async ({ page }) => {
    await saveWeights(page, "40", "50");
    await expect(page.getByText("Total: 90% (must be 100)")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /100/ })).toBeVisible();

    await saveWeights(page, "30", "70");
    await expectMessage(page, "Exam weights saved.");

    await page.reload();
    const form = card(page, "Exam weights");
    await expect(form.getByLabel("Weight %").nth(0)).toHaveValue("30");
    await expect(form.getByLabel("Weight %").nth(1)).toHaveValue("70");
  });

  test("US-04 enters grades and a make-up score that count in the report card", async ({ page, request }) => {
    await saveWeights(page, "40", "60");
    await expectMessage(page, "Exam weights saved.");
    await saveGrade(page, "MIDTERM", "40");
    await saveGrade(page, "FINAL", "30");
    await saveGrade(page, "MAKEUP", "80");

    const student = await ApiUser.login(request, room.student.username);
    const report = await student.must<{ courses: { weightedAverage: number; status: string }[] }>(
      "GET",
      `/students/${room.student.id}/report-card`
    );
    // 40 x 0.4 + 80 x 0.6: the make-up score replaces the final.
    expect(report.courses).toEqual([expect.objectContaining({ weightedAverage: 64, status: "PASSED" })]);
  });

  test("US-03 records attendance and corrects the same day", async ({ page, request }) => {
    const form = card(page, "Attendance");
    const status = form.getByRole("row", { name: room.student.fullName }).getByRole("combobox");
    await form.getByLabel("Date").fill("2026-12-01");

    for (const value of ["ABSENT", "EXCUSED"]) {
      await status.selectOption(value);
      const saved = page.waitForResponse((response) => response.url().endsWith("/attendance"));
      await form.getByRole("button", { name: "Save attendance" }).click();
      expect((await saved).ok()).toBe(true);
      await expectMessage(page, "Attendance saved.");
    }

    const student = await ApiUser.login(request, room.student.username);
    const attendance = await student.must<{ records: unknown[] }>(
      "GET",
      `/students/${room.student.id}/attendance`
    );
    expect(attendance.records).toEqual([
      expect.objectContaining({ date: "2026-12-01", status: "EXCUSED" })
    ]);
  });
});
