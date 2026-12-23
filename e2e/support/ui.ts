import { expect, type Locator, type Page } from "@playwright/test";
import { PASSWORD } from "./api";

export async function signIn(page: Page, username: string, password = PASSWORD): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export function pageTitle(page: Page, name: string): Locator {
  return page.getByRole("heading", { level: 1, name, exact: true });
}

// A titled panel. The title may contain a counter, such as "Courses (1)".
export function card(page: Page, title: string | RegExp): Locator {
  return page
    .locator("section.card")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });
}

export function stat(page: Page, label: string): Locator {
  return page
    .locator("article")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator(".stat-value");
}

export async function expectMessage(page: Page, text: string): Promise<void> {
  await expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
}
