import { expect, test } from "@playwright/test";
import {
  ApiUser,
  MANAGER,
  PASSWORD,
  TEACHER,
  createClassroom,
  saveOrganization,
  unique
} from "./support/api";
import { removeOrganization } from "./support/db";
import { card, expectMessage, pageTitle, signIn, stat } from "./support/ui";

test.describe("Manager flow", () => {
  test("US-06 the setup wizard creates the organization", async ({ page }) => {
    await removeOrganization();
    await signIn(page, MANAGER.username);
    await page.getByRole("link", { name: "Organization", exact: true }).click();

    await page.getByRole("button", { name: /^High school/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Organization name").fill("Ankara Test Lisesi");
    await page.getByLabel("City").fill("Ankara");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Passing score").fill("55");
    await page.getByRole("button", { name: "Create organization" }).click();

    await expectMessage(page, "Organization created.");
    await expect(page.getByRole("banner")).toContainText("Ankara Test Lisesi");

    await page.reload();
    await expect(card(page, "Ankara Test Lisesi")).toContainText("Ankara");
    await expect(card(page, "Academic rules")).toContainText("55");
  });

  test("US-02 creates a class and course, assigns a teacher and enrolls a student", async ({ page }) => {
    const className = unique("9-A");
    const username = unique("student");
    const studentName = `Student ${username}`;
    await signIn(page, MANAGER.username);

    await test.step("create the student account", async () => {
      await page.getByRole("link", { name: "Users & Assignments", exact: true }).click();
      const form = card(page, "Create user");
      await form.getByLabel("Username").fill(username);
      await form.getByLabel("Full name").fill(studentName);
      await form.getByLabel("Password").fill(PASSWORD);
      await form.getByRole("button", { name: "Create account" }).click();
      await expect(page.getByRole("row", { name: username })).toContainText("STUDENT");
    });

    await test.step("create a class with one seat", async () => {
      await page.getByRole("link", { name: "Classes & Capacity", exact: true }).click();
      const form = card(page, "Create class");
      await form.getByLabel("Class name").fill(className);
      await form.getByLabel("Capacity").fill("1");
      await form.getByRole("button", { name: "Save class" }).click();

      const row = page.getByRole("row", { name: className });
      await expect(row).toContainText("Available");
      await row.getByRole("link", { name: "Open" }).click();
      await expect(pageTitle(page, className)).toBeVisible();
    });

    await test.step("add a course", async () => {
      await page.getByLabel("New course name").fill("Mathematics");
      await page.getByLabel("Code (optional)").fill("MAT9");
      await page.getByRole("button", { name: "Add course" }).click();
      await expectMessage(page, "Course created.");
    });

    await test.step("assign the teacher", async () => {
      const form = card(page, "Assign teacher to a course");
      await form.getByLabel("Course").selectOption({ label: "Mathematics" });
      await form.getByLabel("Teacher").selectOption({ label: TEACHER.fullName });
      await form.getByRole("button", { name: "Assign" }).click();
      await expectMessage(page, "Teacher assigned.");
      await expect(page.getByRole("row", { name: "Mathematics" })).toContainText(TEACHER.fullName);
    });

    await test.step("enroll the student", async () => {
      const form = card(page, /^Enroll a student/);
      await form.getByLabel("Student").selectOption({ label: studentName });
      await form.getByRole("button", { name: "Enroll" }).click();
      await expectMessage(page, "Student enrolled.");
      await expect(card(page, "Enrolled students (1)")).toContainText(studentName);
    });

    await test.step("the class is full, so nobody else can be enrolled", async () => {
      await expect(stat(page, "Status")).toHaveText("Full");
      await expect(page.getByRole("button", { name: "Enroll" })).toBeDisabled();
    });
  });

  test("manager configures the grade scale and reviews exam weights read-only", async ({
    page,
    request
  }) => {
    const manager = await ApiUser.login(request, MANAGER.username);
    await saveOrganization(manager, { passingScore: 50, absenceThreshold: 10 });
    const room = await createClassroom(manager);

    await signIn(page, MANAGER.username);
    await page.getByRole("link", { name: "Grades & Report Analysis", exact: true }).click();
    await expect(pageTitle(page, "Grades & Report Analysis")).toBeVisible();
    // The saved scale replaces the form values when it arrives, so wait for it before typing.
    await page.waitForLoadState("networkidle");

    const scale = card(page, "Pass/fail and letter grade scale");
    await scale.getByLabel("Passing score (0-100)").fill("55");
    await scale.getByRole("button", { name: "Add letter grade" }).click();
    await scale.getByLabel("Letter").nth(0).fill("a");
    await scale.getByLabel("Minimum score (0-100)").nth(0).fill("85");
    await scale.getByRole("button", { name: "Add letter grade" }).click();
    await scale.getByLabel("Letter").nth(1).fill("b");
    await scale.getByLabel("Minimum score (0-100)").nth(1).fill("70");
    await scale.getByRole("button", { name: "Save grade scale" }).click();
    await expectMessage(page, "Grade scale saved.");

    await page.reload();
    const reloaded = card(page, "Pass/fail and letter grade scale");
    await expect(reloaded.getByLabel("Passing score (0-100)")).toHaveValue("55");
    await expect(reloaded.getByLabel("Letter").nth(0)).toHaveValue("A");
    await expect(reloaded.getByLabel("Minimum score (0-100)").nth(0)).toHaveValue("85");
    await expect(reloaded.getByLabel("Letter").nth(1)).toHaveValue("B");
    await expect(reloaded.getByLabel("Minimum score (0-100)").nth(1)).toHaveValue("70");

    await page.getByLabel("Class").selectOption({ label: room.className });
    await expect(card(page, "Exam weights")).toBeVisible();
    await expect(card(page, "Exam weights (grade range)")).toHaveCount(0);
    await expect(card(page, "Grade entry")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save weights" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save grade", exact: true })).toHaveCount(0);
  });
});
