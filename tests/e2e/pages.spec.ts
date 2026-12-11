import { expect, test } from "@playwright/test";
import { FORBIDDEN, findForbidden } from "./forbidden";

const PAGES: [path: string, title: RegExp][] = [
  ["/", /생각하는 건축/],
  ["/company", /회사소개/],
  ["/company/location", /회사소개/],
  ["/business", /사업분야/],
  ["/guide", /시공안내/],
];


for (const [path, title] of PAGES) {
  test(`${path} renders its title and no real company details`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    const heading = path === "/" ? page.locator(".main-visual__tit") : page.locator(".sub-visual__tit");
    await expect(heading).toHaveText(title);
    test.skip(FORBIDDEN.length === 0, "FORBIDDEN_STRINGS not set: real-contact check skipped");
    expect(findForbidden(await page.content(), FORBIDDEN), "real company details on the page").toEqual([]);
  });
}

test.describe("main stats", () => {
  test.use({ reducedMotion: "reduce" });
  test("show the seeded final values", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".main-stats__num")).toHaveText([/^15/, /^500/, /^5/, /^92/]);
  });
});

test("location falls back to address and map links without map keys", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/company/location");
  const section = page.locator(".loc-map");
  await section.scrollIntoViewIfNeeded();
  await expect(section).toContainText("경기도 데모시 포트폴리오로 1");
  await expect(section.getByRole("link", { name: "지도 앱에서 길찾기" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("business anchor tab scrolls to its section", async ({ page }) => {
  await page.goto("/business");
  await page.locator(".biz-tab a[href='#floor']").click();
  await expect(page).toHaveURL(/#floor$/);
  await expect(page.locator("#floor")).toBeInViewport();
});

test("main featured works link to the work detail page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".main-work .sec-tit__ko")).toHaveText("대표 실적");
  await expect(page.locator(".main-work .sec-tit__en")).toHaveText("FEATURED WORKS");
  const first = page.locator(".main-work .swiper-slide a").first();
  await expect(first).toHaveAttribute("href", /^\/portfolio\/\d+$/);
  await first.scrollIntoViewIfNeeded();
  await first.click();
  await expect(page).toHaveURL(/\/portfolio\/\d+$/);
  await expect(page.locator("h1.work-detail__tit")).toBeVisible();
});

test("main leads to visit booking and marks demo sections", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".quick-cta a[href='/contact/visit']")).toBeVisible();
  await expect(page.locator("section[data-demo] .demo-badge")).toHaveCount(4);
  const faq = page.locator(".faq-preview details").first();
  await faq.scrollIntoViewIfNeeded();
  await faq.locator("summary").click();
  await expect(faq).toHaveAttribute("open", "");
});

test("company page shows demo history and certifications", async ({ page }) => {
  await page.goto("/company#history");
  await expect(page.locator("#history")).toBeInViewport();
  await expect(page.locator("#history .demo-badge")).toBeVisible();
  await expect(page.locator("#history")).toContainText("2011");
  await expect(page.locator(".certs li").first()).toContainText(/데모-\d{4}-\d{2}/);
});
