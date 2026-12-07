import { expect, type Page } from "@playwright/test";

/** Logs in with the demo credentials the login page prefills. */
export async function loginAsDemo(page: Page) {
  await page.goto("/admin/login");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
