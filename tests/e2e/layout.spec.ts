import { expect, test } from "@playwright/test";

const NAV_PATHS = [
  "/company",
  "/company/location",
  "/business",
  "/portfolio",
  "/guide",
  "/contact",
  "/contact/visit",
  "/contact/faq",
];

test.describe("desktop layout", () => {
  test("header links to every section page", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("header#header");
    for (const path of NAV_PATHS) {
      await expect(header.locator(`a[href="${path}"]`).first()).toHaveCount(1);
    }
  });

  test("footer shows demo contact only", async ({ page }) => {
    await page.goto("/");
    const footer = page.locator("footer");
    await expect(footer).toContainText("000-0000-0000");
    await expect(footer).toContainText("demo@jayeon-platform.example");
  });

  test("header switches KR / EN instead of showing a phone number, and keeps the choice", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("header#header");
    await expect(header.locator(".header__util")).not.toContainText("000-0000-0000");
    await header.getByRole("button", { name: "English" }).click();
    await expect(header.getByRole("link", { name: "Portfolio", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.goto("/guide");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("header#header").getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    await page.locator("header#header").getByRole("button", { name: "한국어" }).click();
    await expect(page.locator("header#header").getByRole("link", { name: "시공실적", exact: true })).toBeVisible();
  });
});

test.describe("mobile menu", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("opens with the menu button and closes with Escape", async ({ page }) => {
    await page.goto("/");
    const menu = page.locator("#mMenu");
    await page.getByRole("button", { name: "전체메뉴 열기" }).click();
    await expect(menu).toHaveAttribute("aria-hidden", "false");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-hidden", "true");
  });
});

test.describe("content stays visible without motion", () => {
  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("reveal targets are visible immediately", async ({ page }) => {
      await page.goto("/");
      const first = page.locator("[data-reveal]").first();
      await expect(first).toBeVisible();
      await expect(first).toHaveCSS("opacity", "1");
    });
  });

  test.describe("javascript disabled", () => {
    test.use({ javaScriptEnabled: false });
    test("reveal targets are visible", async ({ page }) => {
      await page.goto("/");
      const first = page.locator("[data-reveal]").first();
      await expect(first).toBeVisible();
      await expect(first).toHaveCSS("opacity", "1");
    });
  });

  test.describe("app bundle fails to load", () => {
    test("reveal targets become visible anyway", async ({ page }) => {
      // The inline boot script still runs and hides [data-reveal]; no JS chunk from /_next/static ever arrives (CSS still does).
      await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, (route) => route.abort());
      await page.goto("/business");
      const last = page.locator("[data-reveal]").last();
      await expect(last).toHaveCSS("opacity", "1", { timeout: 6_000 });
    });
  });
});

test.describe("mobile menu and history", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("browser back closes an open menu", async ({ page }) => {
    await page.goto("/company");
    await page.getByRole("button", { name: "전체메뉴 열기" }).click();
    await page.locator("#mMenu").getByRole("button", { name: "사업분야" }).click();
    await page.locator('#mMenu .m-menu__dep2 a[href^="/business"]').first().click();
    await expect(page).toHaveURL(/\/business/);
    await page.getByRole("button", { name: "전체메뉴 열기" }).click();
    await expect(page.locator("body")).toHaveClass(/is-lock/);
    await page.goBack();
    await expect(page).toHaveURL(/\/company$/);
    await expect(page.locator("body")).not.toHaveClass(/is-lock/);
    await expect(page.locator("#mMenu")).toHaveAttribute("aria-hidden", "true");
  });
});

test.describe("mobile CTA bar", () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

  test("is fixed at the bottom without hiding the footer or the quick menu", async ({ page }) => {
    await page.goto("/company");
    const bar = page.locator("nav.cta-bar");
    await expect(bar).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator(".footer__copy")).toBeInViewport();
    const barBox = (await bar.boundingBox())!;
    const copy = (await page.locator(".footer__copy").boundingBox())!;
    expect(copy.y + copy.height).toBeLessThanOrEqual(barBox.y);
    const tel = (await page.locator(".quick__btn--tel").boundingBox())!;
    expect(tel.y + tel.height).toBeLessThanOrEqual(barBox.y);
  });

  test("marks the visit booking page as current", async ({ page }) => {
    await page.goto("/contact/visit");
    await expect(page.locator("nav.cta-bar a[href='/contact/visit']")).toHaveAttribute("aria-current", "page");
  });
});

test.describe("no CTA bar", () => {
  test("on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.locator("nav.cta-bar")).toBeHidden();
  });

  test("on admin pages", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/login");
    await expect(page.locator("nav.cta-bar")).toHaveCount(0);
  });
});

test("admin pages get no bottom padding for the public CTA bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/login");
  await expect(page.locator("body")).toHaveCSS("padding-bottom", "0px");
});

test.describe("first screen", () => {
  test.use({ reducedMotion: "reduce" });

  test("desktop: the contact strip starts below the hero instead of overlapping it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const hero = (await page.locator(".main-visual").boundingBox())!;
    const strip = (await page.locator(".quick-cta").boundingBox())!;
    expect(strip.y).toBeGreaterThanOrEqual(hero.y + hero.height - 1);
    expect(hero.y + hero.height).toBeGreaterThanOrEqual(900 - 1);
  });

  test("mobile: the slide counter is not hidden behind the bottom CTA bar", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const counter = (await page.locator(".main-visual__count").boundingBox())!;
    const bar = (await page.locator("nav.cta-bar").boundingBox())!;
    expect(counter.y + counter.height).toBeLessThanOrEqual(bar.y);
  });
});
