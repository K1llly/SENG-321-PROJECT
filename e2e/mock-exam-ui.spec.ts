import { expect, test, type Page } from "@playwright/test";
import { ApiUser, MANAGER, createClassroom, saveOrganization, unique, type Classroom } from "./support/api";
import { card, expectMessage, pageTitle, signIn } from "./support/ui";

const RULES = { passingScore: 50, absenceThreshold: 10 };

async function loginAs(page: Page, username: string): Promise<void> {
  await page.goto("/login");
  // The app may still be loading the current user and would store it again after the clear.
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => localStorage.clear());
  await signIn(page, username);
}

test.describe("Mock exam UI flow (US-07)", () => {
  let manager: ApiUser;
  let room: Classroom;

  test.beforeEach(async ({ request }) => {
    manager = await ApiUser.login(request, MANAGER.username);
    await saveOrganization(manager, RULES);
    room = await createClassroom(manager);
  });

  test("manager creates a template and session; teacher enters results; student sees own net", async ({ page }) => {
    const templateName = unique("UI Template");
    const sessionTitle = unique("UI Mock Exam");

    await loginAs(page, MANAGER.username);
    await page.getByRole("link", { name: "Mock Exams", exact: true }).click();
    await expect(pageTitle(page, "Mock Exams")).toBeVisible();

    const templateForm = card(page, "New mock exam template");
    await templateForm.getByLabel("Template name").fill(templateName);
    await templateForm.getByLabel("Wrong answer penalty").selectOption("3");
    await templateForm.getByLabel("Subject").nth(0).fill("Math");
    await templateForm.getByLabel("Question count").nth(0).fill("20");
    await templateForm.getByRole("button", { name: "Add section" }).click();
    await templateForm.getByLabel("Subject").nth(1).fill("Science");
    await templateForm.getByLabel("Question count").nth(1).fill("10");
    await templateForm.getByRole("button", { name: "Create template" }).click();
    await expectMessage(page, "Template created.");
    await expect(page.getByRole("row", { name: new RegExp(templateName) })).toBeVisible();

    const sessionForm = card(page, "New mock exam session");
    await sessionForm.getByLabel("Title").fill(sessionTitle);
    await sessionForm.getByLabel("Template").selectOption({ label: `${templateName} (30 questions)` });
    await sessionForm.getByLabel("Class").selectOption({ label: room.className });
    const finalGrade = sessionForm.getByLabel("Count this exam towards the final grade");
    await expect(finalGrade).toBeDisabled();
    await sessionForm.getByRole("button", { name: "Create session" }).click();
    await expectMessage(page, "Mock exam session created.");
    await expect(page.getByRole("row", { name: new RegExp(sessionTitle) })).toBeVisible();

    await loginAs(page, room.teacher.username);
    await page.getByRole("link", { name: "Mock Exam Results", exact: true }).click();
    await expect(pageTitle(page, "Mock Exam Results")).toBeVisible();
    await expect(page.getByRole("heading", { name: sessionTitle })).toBeVisible();
    const studentRow = page.getByRole("row", { name: new RegExp(room.student.fullName) });
    await studentRow.getByRole("button", { name: "Enter results" }).click();

    const resultForm = card(page, `Enter results - ${room.student.fullName}`);
    await resultForm.getByLabel("Math correct").fill("14");
    await resultForm.getByLabel("Math wrong").fill("4");
    await resultForm.getByLabel("Science correct").fill("6");
    await resultForm.getByLabel("Science wrong").fill("1");
    await expect(resultForm.getByText("12.67")).toBeVisible();
    await resultForm.getByRole("button", { name: "Save results" }).click();
    await expectMessage(page, "Results saved.");
    await expect(page.getByRole("row", { name: new RegExp(room.student.fullName) })).toContainText("Complete");
    await expect(page.getByRole("row", { name: new RegExp(room.student.fullName) })).toContainText("18.33");

    await loginAs(page, room.student.username);
    await page.getByRole("link", { name: "Mock Exams", exact: true }).click();
    await expect(pageTitle(page, "Mock Exams")).toBeVisible();
    const studentCard = page.locator("section.card").filter({ hasText: sessionTitle });
    await expect(studentCard).toBeVisible();
    await expect(studentCard.getByRole("row", { name: /Math/ })).toContainText("12.67");
    await expect(studentCard).toContainText("18.33");
  });

  test("manager editing a template exits edit mode and keeps the saved name", async ({ page }) => {
    const templateName = unique("Editable Template");
    const renamed = `${templateName} v2`;

    await loginAs(page, MANAGER.username);
    await page.getByRole("link", { name: "Mock Exams", exact: true }).click();
    const form = card(page, "New mock exam template");
    await form.getByLabel("Template name").fill(templateName);
    await form.getByLabel("Subject").nth(0).fill("Math");
    await form.getByLabel("Question count").nth(0).fill("10");
    await form.getByRole("button", { name: "Create template" }).click();
    await expectMessage(page, "Template created.");

    const row = page.getByRole("row", { name: new RegExp(templateName) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Edit" }).click();
    const editForm = card(page, "Edit template");
    await editForm.getByLabel("Template name").fill(renamed);
    await editForm.getByRole("button", { name: "Save template" }).click();
    await expectMessage(page, "Template updated.");

    await expect(card(page, "Edit template")).toHaveCount(0);
    const freshForm = card(page, "New mock exam template");
    await expect(freshForm).toBeVisible();
    await expect(freshForm.getByLabel("Template name")).toHaveValue("");
    await expect(page.getByRole("row", { name: new RegExp(renamed) })).toBeVisible();
  });

  test("creating a template preserves a half-filled session form", async ({ page }) => {
    const templateName = unique("Second Template");
    await manager.must("POST", "/mock-exams/templates", {
      name: unique("Starter Template"),
      wrongPenaltyRatio: 4,
      sections: [{ subject: "Math", questionCount: 10 }]
    });

    await loginAs(page, MANAGER.username);
    await page.getByRole("link", { name: "Mock Exams", exact: true }).click();
    const sessionForm = card(page, "New mock exam session");
    await sessionForm.getByLabel("Title").fill("Half-filled session");
    await sessionForm.getByLabel("Exam date").fill("2026-12-21");

    const templateForm = card(page, "New mock exam template");
    await templateForm.getByLabel("Template name").fill(templateName);
    await templateForm.getByLabel("Subject").nth(0).fill("Science");
    await templateForm.getByLabel("Question count").nth(0).fill("10");
    await templateForm.getByRole("button", { name: "Create template" }).click();
    await expectMessage(page, "Template created.");

    const sessionAfter = card(page, "New mock exam session");
    await expect(sessionAfter.getByLabel("Title")).toHaveValue("Half-filled session");
    await expect(sessionAfter.getByLabel("Exam date")).toHaveValue("2026-12-21");
  });

  test("teacher can save partial results without filling missing sections", async ({ page }) => {
    const examDate = "2026-12-20";
    const sessionTitle = unique("Partial Session");
    const templateName = unique("No Penalty Template");
    const template = await manager.must<{ id: string }>("POST", "/mock-exams/templates", {
      name: templateName,
      wrongPenaltyRatio: 0,
      sections: [
        { subject: "Math", questionCount: 20 },
        { subject: "Science", questionCount: 10 }
      ]
    });
    await manager.must("POST", "/mock-exams/sessions", {
      templateId: template.id,
      classroomId: room.classId,
      title: sessionTitle,
      examDate
    });

    await loginAs(page, room.teacher.username);
    await page.getByRole("link", { name: "Mock Exam Results", exact: true }).click();
    await expect(page.getByRole("heading", { name: sessionTitle })).toBeVisible();
    const detailCard = page
      .locator("section.card")
      .filter({ has: page.getByRole("heading", { name: sessionTitle, exact: true }) });
    await expect(detailCard).toContainText("30 questions, No penalty");

    const studentRow = page.getByRole("row", { name: new RegExp(room.student.fullName) });
    await studentRow.getByRole("button", { name: "Enter results" }).click();
    const resultForm = card(page, `Enter results - ${room.student.fullName}`);
    await resultForm.getByLabel("Math correct").fill("14");
    await resultForm.getByLabel("Math wrong").fill("4");
    await resultForm.getByRole("button", { name: "Save results" }).click();
    await expectMessage(page, "Results saved.");

    const updatedRow = page.getByRole("row", { name: new RegExp(room.student.fullName) });
    await expect(updatedRow).toContainText("Partial");
    await expect(updatedRow).not.toContainText("Complete");
    await updatedRow.getByRole("button", { name: "Edit results" }).click();

    const editForm = card(page, `Enter results - ${room.student.fullName}`);
    await expect(editForm.getByLabel("Math correct")).toHaveValue("14");
    await expect(editForm.getByLabel("Science correct")).toHaveValue("");
    await expect(editForm.getByLabel("Science wrong")).toHaveValue("");
  });
});
