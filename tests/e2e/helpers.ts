import { expect, type Page } from "@playwright/test";

/** Logs in with the demo credentials the login page prefills. */
export async function loginAsDemo(page: Page) {
  await page.goto("/admin/login");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** Logs in as the owner with OWNER_EMAIL / OWNER_PASSWORD (the same values `npm run seed` creates the account from). */
export async function loginAsOwner(page: Page) {
  const email = process.env.OWNER_EMAIL;
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) throw new Error("OWNER_EMAIL and OWNER_PASSWORD are required (see .env.example)");
  await page.goto("/admin/login");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호").fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
