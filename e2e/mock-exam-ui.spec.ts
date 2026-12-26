import { expect, test, type Page } from "@playwright/test";
import { ApiUser, MANAGER, createClassroom, saveOrganization, unique, type Classroom } from "./support/api";
import { card, expectMessage, pageTitle, signIn } from "./support/ui";

const RULES = { passingScore: 50, absenceThreshold: 10 };

async function loginAs(page: Page, username: string): Promise<void> {
  await page.goto("/login");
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
});
