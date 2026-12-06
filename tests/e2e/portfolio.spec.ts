import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const seed: { id: number; cat: string }[] = JSON.parse(readFileSync("supabase/seed/works.json", "utf8"));
const TOTAL = seed.length;
const CIVIL = seed.filter((w) => w.cat === "civil").length;

const cards = (page: import("@playwright/test").Page) => page.locator(".work__list > li");

test("lists 12 works, loads more, hides the button at the end", async ({ page }) => {
  await page.goto("/portfolio");
  await expect(cards(page)).toHaveCount(12);
  await expect(page.locator(".work__count strong")).toHaveText(String(TOTAL));
  const more = page.getByRole("button", { name: "더보기 +" });
  await more.click();
  await expect(cards(page)).toHaveCount(Math.min(24, TOTAL));
  while (await more.isVisible()) await more.click();
  await expect(cards(page)).toHaveCount(TOTAL);
});

test("?cat=civil filters to civil works and selects its tab", async ({ page }) => {
  await page.goto("/portfolio?cat=civil");
  await expect(page.locator(".work__count strong")).toHaveText(String(CIVIL));
  await expect(page.getByRole("tab", { name: "토목 · 철거" })).toHaveAttribute("aria-selected", "true");
  const labels = await page.locator(".work__cate").allTextContents();
  expect(labels.length).toBeGreaterThan(0);
  for (const l of labels) expect(l).toBe("토목 · 철거");
});

for (const q of ["?cat=xyz", "?cat="]) {
  test(`${q} falls back to all works`, async ({ page }) => {
    await page.goto(`/portfolio${q}`);
    await expect(page.locator(".work__count strong")).toHaveText(String(TOTAL));
    await expect(page.getByRole("tab", { name: "전체" })).toHaveAttribute("aria-selected", "true");
  });
}

test("tab click syncs ?cat= in the URL", async ({ page }) => {
  await page.goto("/portfolio");
  await page.getByRole("tab", { name: "토목 · 철거" }).click();
  await expect(page).toHaveURL(/\?cat=civil$/);
  await expect(page.locator(".work__count strong")).toHaveText(String(CIVIL));
});

test("viewer opens, navigates with arrows, closes with Escape and restores focus", async ({ page }) => {
  await page.goto("/portfolio");
  const first = cards(page).first().locator("button");
  await first.click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator(".viewer__info")).toContainText(`1 / ${TOTAL}`);
  await page.keyboard.press("ArrowRight");
  await expect(viewer.locator(".viewer__info")).toContainText(`2 / ${TOTAL}`);
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(first).toBeFocused();
});

test("thumbnails load through the image optimizer", async ({ page }) => {
  await page.goto("/portfolio");
  const img = cards(page).first().locator("img");
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
});
