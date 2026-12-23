import { expect, test } from "@playwright/test";
import { MANAGER, TEACHER } from "./support/api";
import { pageTitle, signIn } from "./support/ui";

test.describe("US-01 Sign in", () => {
  const homes = [
    { role: "manager", username: MANAGER.username, title: "Dashboard", panel: "Manager panel" },
    { role: "teacher", username: TEACHER.username, title: "My Classes", panel: "Teacher panel" },
    { role: "student", username: "student_ali", title: "Report Card", panel: "Student panel" }
  ];

  for (const home of homes) {
    test(`${home.role} lands on the ${home.title} page`, async ({ page }) => {
      await signIn(page, home.username);

      await expect(pageTitle(page, home.title)).toBeVisible();
      await expect(page.getByText(home.panel)).toBeVisible();
    });
  }

  test("a wrong password shows an error and does not sign in", async ({ page }) => {
    await signIn(page, MANAGER.username, "wrong-password");

    await expect(page.getByRole("alert")).toHaveText("Username or password is incorrect.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("logging out closes the session", async ({ page }) => {
    await signIn(page, MANAGER.username);
    await expect(pageTitle(page, "Dashboard")).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });
});
