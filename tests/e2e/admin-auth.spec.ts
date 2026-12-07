import { expect, test, type Page } from "@playwright/test";

export async function loginAsDemo(page: Page) {
  await page.goto("/admin/login");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("anonymous /admin redirects to the login page", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("anonymous /admin/inquiries redirects to the login page", async ({ page }) => {
  await page.goto("/admin/inquiries");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("demo logs in with the prefilled credentials and sees the demo banner", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByText("면접관용 데모 계정이 입력되어 있습니다")).toBeVisible();
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("데모 계정 · 매일 03:00에 초기화됩니다")).toBeVisible();
});

test("a wrong password shows an error", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("비밀번호").fill("wrong-password");
  await page.getByRole("button", { name: "로그인" }).click();
  // Scoped: Next's route announcer is also role="alert".
  await expect(page.locator(".admin-login__form").getByRole("alert")).toHaveText("이메일 또는 비밀번호가 올바르지 않습니다.");
});

test("logout returns to login and /admin redirects again", async ({ page }) => {
  await loginAsDemo(page);
  await page.getByRole("button", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
