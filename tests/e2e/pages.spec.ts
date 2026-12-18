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

test.describe("home motion with reduced motion on", () => {
  test.use({ reducedMotion: "reduce" });
  test("still draw and count up to the seeded values", async ({ page }) => {
    await page.goto("/");
    await page.locator(".main-stats__list").scrollIntoViewIfNeeded();
    await expect(page.locator(".main-stats__item.is-play")).toHaveCount(4);
    await expect(page.locator(".main-stats__num")).toHaveText([/^15/, /^500/, /^5/, /^92/]);
  });

  test("the partner marquee still flows", async ({ page }) => {
    await page.goto("/");
    await page.locator(".partner-strip").scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const track = page.locator(".partner-strip__track");
    await expect(track).toHaveCSS("animation-name", "partner-flow");
    await expect(track).toHaveCSS("animation-play-state", "running");
    await expect(page.getByRole("button", { name: "협력사 목록 흐름 멈춤" })).toBeVisible();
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

/** WCAG contrast of an element's text against the nearest opaque background behind it. */
async function contrast(page: import("@playwright/test").Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    let bg: number[] = [255, 255, 255];
    for (let n: Element | null = el; n; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] === 1)) { bg = c.slice(0, 3); break; }
    }
    const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(bg)].sort((x, y) => y - x);
    return (a! + 0.05) / (b! + 0.05);
  });
}

test("new home and company text meets WCAG AA contrast", async ({ page }) => {
  await page.goto("/");
  expect(await contrast(page, ".quick-cta__item--tel .quick-cta__desc")).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page, ".cert-strip__item span")).toBeGreaterThanOrEqual(4.5);
  expect(await contrast(page, ".partner-strip__list li")).toBeGreaterThanOrEqual(3);
  await page.goto("/company");
  expect(await contrast(page, ".certs dd")).toBeGreaterThanOrEqual(4.5);
});

test("the partner marquee stops with its pause button", async ({ page }) => {
  await page.goto("/");
  const track = page.locator(".partner-strip__track");
  // The track itself moves (never "stable"), so scroll to its section instead.
  await page.locator(".partner-strip").scrollIntoViewIfNeeded();
  await expect(track).toHaveCSS("animation-play-state", "running");
  await page.getByRole("button", { name: "협력사 목록 흐름 멈춤" }).click();
  // Move the pointer and focus away: the button alone must keep it paused (not just :hover / :focus-within).
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(track).toHaveCSS("animation-play-state", "paused");
});
