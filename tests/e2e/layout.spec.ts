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
