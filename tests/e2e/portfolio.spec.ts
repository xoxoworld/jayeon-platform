import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const seed: { id: number; cat: string }[] = JSON.parse(readFileSync("supabase/seed/works.json", "utf8"));
const TOTAL = seed.length;
const IN_PROGRESS = JSON.parse(readFileSync("supabase/seed/work-details.json", "utf8")).filter((w: { status: string }) => w.status === "in_progress").length;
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

test("thumbnails load through the image optimizer", async ({ page }) => {
  await page.goto("/portfolio");
  const img = cards(page).first().locator("img");
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
});

test("filter tabs follow the ARIA tabs keyboard pattern", async ({ page }) => {
  await page.goto("/portfolio");
  const all = page.getByRole("tab", { name: "전체" });
  await expect(all).toHaveAttribute("tabindex", "0");
  await expect(page.getByRole("tab", { name: "철골 · 판넬" })).toHaveAttribute("tabindex", "-1");
  await all.focus();
  await page.keyboard.press("ArrowRight");
  const steel = page.getByRole("tab", { name: "철골 · 판넬" });
  await expect(steel).toBeFocused();
  await expect(steel).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel");
  await expect(panel).toHaveAttribute("aria-labelledby", (await steel.getAttribute("id"))!);
  await page.keyboard.press("ArrowLeft");
  await expect(all).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab").last()).toBeFocused();
});

test("rapid tab clicks settle on the last choice", async ({ page }) => {
  await page.goto("/portfolio");
  // Slow down any server round-trip so a stale response would land after the second click.
  await page.route(/[?&]_rsc=/, async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.getByRole("tab", { name: "토목 · 철거" }).click();
  const floor = page.getByRole("tab", { name: "방수 · 바닥" });
  await floor.click();
  // Sample for 2s: the selection must never jump back to the first click.
  for (let t = 0; t < 20; t++) {
    expect(await floor.getAttribute("aria-selected"), `at ${t * 100}ms`).toBe("true");
    await page.waitForTimeout(100);
  }
  await expect(page).toHaveURL(/\?cat=floor$/);
});

test("?q=수원 narrows the list and survives a reload", async ({ page }) => {
  await page.goto("/portfolio?q=수원");
  const count = page.locator(".work__count strong");
  await expect(page.getByRole("searchbox", { name: "실적 검색" })).toHaveValue("수원");
  const n = Number(await count.textContent());
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(TOTAL);
  await page.reload();
  await expect(count).toHaveText(String(n));
  await expect(page.getByRole("searchbox", { name: "실적 검색" })).toHaveValue("수원");
});

test("typing in search filters and syncs ?q= after the debounce", async ({ page }) => {
  await page.goto("/portfolio");
  await page.getByRole("searchbox", { name: "실적 검색" }).fill("수원");
  await expect(page).toHaveURL(/\?q=/);
  await expect(page.locator(".work__count strong")).not.toHaveText(String(TOTAL));
});

test("?status=in_progress&year=2024 has no results and resets from the empty state", async ({ page }) => {
  await page.goto("/portfolio?status=in_progress&year=2024");
  await expect(page.locator(".work__count strong")).toHaveText("0");
  await expect(page.getByText("조건에 맞는 실적이 없습니다")).toBeVisible();
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await expect(page.locator(".work__count strong")).toHaveText(String(TOTAL));
  await expect(page).toHaveURL(/\/portfolio$/);
});

test("status button filters to in-progress works", async ({ page }) => {
  await page.goto("/portfolio");
  const btn = page.getByRole("button", { name: "진행중", exact: true });
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".work__count strong")).toHaveText(String(IN_PROGRESS));
  await expect(page).toHaveURL(/status=in_progress/);
});

test("invalid ?year=abc&status=foo falls back to all works", async ({ page }) => {
  await page.goto("/portfolio?year=abc&status=foo");
  await expect(page.locator(".work__count strong")).toHaveText(String(TOTAL));
});

test("cards link to the detail page", async ({ page }) => {
  await page.goto("/portfolio");
  const link = cards(page).first().locator("a");
  await expect(link).toHaveAttribute("href", /^\/portfolio\/\d+$/);
});

test("list view never requests a map SDK", async ({ page }) => {
  const sdk: string[] = [];
  page.on("request", (r) => {
    if (/dapi\.kakao\.com|oapi\.map\.naver\.com/.test(r.url())) sdk.push(r.url());
  });
  await page.goto("/portfolio");
  await expect(cards(page)).toHaveCount(12);
  await page.waitForLoadState("networkidle");
  expect(sdk).toEqual([]);
});

test("?view=map without map keys shows the notice, and a region button reveals its cards", async ({ page }) => {
  await page.goto("/portfolio?view=map");
  await expect(page.getByRole("button", { name: "지도", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("지도를 불러오지 못했습니다. 아래 지역 목록을 이용해 주세요.")).toBeVisible();
  await expect(page.locator(".work__list")).toHaveCount(0);
  const region = page.locator(".region-list__btn").first();
  const count = Number((await region.locator(".region-list__count").textContent())!);
  await region.click();
  await expect(region).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".work__map-works .work__list > li")).toHaveCount(count);
  await page.locator(".work__map-works .work__card").first().click();
  await expect(page).toHaveURL(/\/portfolio\/\d+$/);
});

test("the 목록/지도 toggle switches view and syncs ?view=", async ({ page }) => {
  await page.goto("/portfolio");
  await page.getByRole("button", { name: "지도", exact: true }).click();
  await expect(page).toHaveURL(/view=map/);
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page).not.toHaveURL(/view=/);
  await expect(cards(page)).toHaveCount(12);
});
