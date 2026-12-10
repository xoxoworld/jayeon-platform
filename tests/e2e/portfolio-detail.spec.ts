import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const service = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;

test("a list card opens the detail page with its info table", async ({ page }) => {
  await page.goto("/portfolio");
  const card = page.locator(".work__list > li a").first();
  const title = (await card.locator(".work__tit").textContent())!;
  await card.click();
  await expect(page).toHaveURL(/\/portfolio\/\d+$/);
  await expect(page.locator(".work-detail__tit")).toHaveText(title);
  await expect(page.getByRole("heading", { name: "공사 정보" })).toBeVisible();
  await expect(page.locator(".work-detail__info dt").first()).toHaveText("분야");
  await expect(page.getByRole("link", { name: /견적문의/ })).toHaveAttribute("href", "/contact");
});

test("clicking the cover opens the viewer; Esc closes it and returns focus", async ({ page }) => {
  await page.goto("/portfolio");
  await page.locator(".work__list > li a").first().click();
  await expect(page).toHaveURL(/\/portfolio\/\d+$/);
  const opener = page.getByRole("button", { name: "시공 사진 크게 보기" });
  await opener.focus();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "시공 사진 크게보기" });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "닫기" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a single-photo work has no gallery grid", async ({ page }) => {
  await page.goto("/portfolio");
  await page.locator(".work__list > li a").first().click();
  await expect(page.locator(".work-detail__tit")).toBeVisible();
  await expect(page.locator(".work-detail__gallery")).toHaveCount(0);
});

test("next goes to the same category", async ({ page }) => {
  await page.goto("/portfolio?cat=civil");
  await page.locator(".work__list > li a").first().click();
  const category = (await page.locator(".work-detail__badge").first().textContent())!;
  await page.getByRole("link", { name: /다음 실적/ }).click();
  await expect(page).toHaveURL(/\/portfolio\/\d+$/);
  await expect(page.locator(".work-detail__badge").first()).toHaveText(category);
});

for (const id of ["abc", "0", "99999999"]) {
  test(`/portfolio/${id} is a 404`, async ({ page }) => {
    const res = await page.goto(`/portfolio/${id}`);
    expect(res?.status()).toBe(404);
  });
}

test("an unpublished work and a demo work are 404", async ({ page }) => {
  test.skip(!service, "needs SUPABASE_SERVICE_ROLE_KEY");
  const base = { category_slug: "steel", title: `__test__detail-${Date.now().toString(36)}` };
  const { data, error } = await service!
    .from("works")
    .insert([
      { ...base, is_published: false },
      { ...base, is_published: true, is_demo: true },
    ])
    .select("id");
  expect(error).toBeNull();
  const ids = data!.map((r) => r.id as number);
  try {
    for (const id of ids) {
      const res = await page.goto(`/portfolio/${id}`);
      expect(res?.status(), `work ${id}`).toBe(404);
    }
  } finally {
    await service!.from("works").delete().in("id", ids);
  }
});
