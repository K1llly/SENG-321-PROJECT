import { expect, test, type Page } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  createAccount,
  createClassroom,
  saveOrganization,
  unique,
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
      await form.getByLabel("Exam name").fill(examType);
    }
    await form.getByLabel("Score").fill(score);

    const saved = page.waitForResponse((response) => response.url().endsWith("/grades"));
    await form.getByRole("button", { name: "Save grade" }).click();
    // A make-up is stored next to the final, not over it.
    expect(await (await saved).json()).toMatchObject({ isMakeUp: examType === "MAKEUP" });
    await expectMessage(page, "Grade saved.");
  }

  test("only assigned courses appear in the teacher panel", async ({ page, request }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    const otherTeacher = await createAccount(manager, "TEACHER");
    const otherCourseName = unique("Other Course");
    const { id: otherCourseId } = await manager.must<{ id: string }>(
      "POST",
      `/classes/${room.classId}/courses`,
      { name: otherCourseName }
    );
    await manager.must("POST", `/classes/${room.classId}/teachers`, {
      courseId: otherCourseId,
      teacherId: otherTeacher.id
    });

    const teacherApi = await ApiUser.login(request, room.teacher.username);
    const courses = await teacherApi.must<{ id: string }[]>("GET", `/classes/${room.classId}/courses`);
    expect(courses.map((course) => course.id)).toEqual([room.courseId]);

    await page.goto("/dashboard/my-classes");
    await expect(pageTitle(page, "My Classes")).toBeVisible();
    const classCard = card(page, room.className);
    await expect(classCard.getByRole("row", { name: room.courseName })).toBeVisible();
    await expect(classCard.getByRole("row", { name: otherCourseName })).toHaveCount(0);
  });

  test("US-04 configures pass/fail score and letter grade intervals", async ({ page }) => {
    await page.goto("/dashboard/grading");
    await expect(pageTitle(page, "Grades & Report Analysis")).toBeVisible();

    const form = card(page, "Pass/fail and letter grade scale");
    await form.getByLabel("Passing score (0-100)").fill("55");
    await form.getByRole("button", { name: "Add letter grade" }).click();
    await form.getByLabel("Letter").nth(0).fill("a");
    await form.getByLabel("Minimum score (0-100)").nth(0).fill("85");
    await form.getByRole("button", { name: "Add letter grade" }).click();
    await form.getByLabel("Letter").nth(1).fill("b");
    await form.getByLabel("Minimum score (0-100)").nth(1).fill("70");
    await form.getByRole("button", { name: "Save grade scale" }).click();
    await expectMessage(page, "Grade scale saved.");

    await page.reload();
    const reloaded = card(page, "Pass/fail and letter grade scale");
    await expect(reloaded.getByLabel("Passing score (0-100)")).toHaveValue("55");
    await expect(reloaded.getByLabel("Letter").nth(0)).toHaveValue("A");
    await expect(reloaded.getByLabel("Minimum score (0-100)").nth(0)).toHaveValue("85");
    await expect(reloaded.getByLabel("Letter").nth(1)).toHaveValue("B");
    await expect(reloaded.getByLabel("Minimum score (0-100)").nth(1)).toHaveValue("70");
  });

  test("US-04 accepts custom exam names and grades them", async ({ page }) => {
    await page.goto("/dashboard/grading");
    await expect(pageTitle(page, "Grades & Report Analysis")).toBeVisible();
    await page.getByLabel("Class").selectOption({ label: room.className });

    const weights = card(page, "Exam weights (grade range)");
    await expect(weights).toBeVisible();
    await weights.getByLabel("Exam name").nth(0).fill("quiz 1");
    await weights.getByLabel("Exam name").nth(1).fill("project");
    await weights.getByLabel("Weight %").nth(0).fill("40");
    await weights.getByLabel("Weight %").nth(1).fill("60");
    await weights.getByRole("button", { name: "Save weights" }).click();
    await expectMessage(page, "Exam weights saved.");
    await expect(weights.getByLabel("Exam name").nth(0)).toHaveValue("QUIZ 1");
    await expect(weights.getByLabel("Exam name").nth(1)).toHaveValue("PROJECT");

    const gradeForm = card(page, "Grade entry");
    const examInput = gradeForm.getByLabel("Exam name");
    await expect(examInput).toHaveValue("QUIZ 1");
    await examInput.click();
    await expect(gradeForm.getByRole("option", { name: "QUIZ 1" })).toBeVisible();
    await expect(gradeForm.getByRole("option", { name: "PROJECT" })).toBeVisible();
    await examInput.fill("proj");
    await expect(gradeForm.getByRole("option", { name: "QUIZ 1" })).toHaveCount(0);
    await gradeForm.getByRole("option", { name: "PROJECT" }).click();
    await expect(examInput).toHaveValue("PROJECT");
    await gradeForm.getByLabel("Score").fill("80");
    const saved = page.waitForResponse((response) => response.url().endsWith("/grades"));
    await gradeForm.getByRole("button", { name: "Save grade" }).click();
    expect((await saved).ok()).toBe(true);
    await expectMessage(page, "Grade saved.");
  });

  test("US-04 grade entry student picker searches enrolled students", async ({ page, request }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    const extra = await createAccount(manager, "STUDENT");
    await manager.must("POST", `/classes/${room.classId}/enrollments`, { studentId: extra.id });

    await page.goto("/dashboard/grading");
    await expect(pageTitle(page, "Grades & Report Analysis")).toBeVisible();
    await page.getByLabel("Class").selectOption({ label: room.className });

    const form = card(page, "Grade entry");
    const studentInput = form.getByLabel("Student");
    await expect(studentInput).toHaveValue(room.student.fullName);
    await studentInput.click();
    await expect(form.getByRole("option", { name: room.student.fullName })).toBeVisible();
    await expect(form.getByRole("option", { name: extra.fullName })).toBeVisible();

    await studentInput.fill(extra.fullName);
    await expect(form.getByRole("option", { name: room.student.fullName })).toHaveCount(0);
    await form.getByRole("option", { name: extra.fullName }).click();
    await expect(studentInput).toHaveValue(extra.fullName);
  });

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
