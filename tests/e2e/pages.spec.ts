import { expect, test } from "@playwright/test";

const PAGES: [path: string, title: RegExp][] = [
  ["/", /생각하는 건축/],
  ["/company", /회사소개/],
  ["/company/location", /회사소개/],
  ["/business", /사업분야/],
  ["/guide", /시공안내/],
];

// Real company details from the original site must never be served.
const FORBIDDEN = ["[redacted-phone]", "[redacted-phone]", "[redacted-email]", "[redacted-name]", "[redacted-street]"];

for (const [path, title] of PAGES) {
  test(`${path} renders its title and no real company details`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    const heading = path === "/" ? page.locator(".main-visual__tit") : page.locator(".sub-visual__tit");
    await expect(heading).toHaveText(title);
    const html = await page.content();
    for (const s of FORBIDDEN) expect(html, `found "${s}" on ${path}`).not.toContain(s);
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
  // Resource 404s (prefetch of routes built in later tasks) are not script errors.
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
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
