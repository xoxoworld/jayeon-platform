import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { loginAsDemo, loginAsOwner } from "./helpers";

// These tests publish and delete works; chromium (portfolio.spec.ts) runs first, see playwright.config.ts.
test.describe.configure({ mode: "serial" });

const PREFIX = "__test__";

async function photo() {
  return sharp({ create: { width: 2000, height: 1500, channels: 3, background: { r: 90, g: 120, b: 160 } } })
    .jpeg()
    .toBuffer();
}

async function publicCount(page: Page) {
  await page.goto("/portfolio");
  return Number(await page.locator(".work__count strong").textContent());
}

/** Creates a published work with one photo and returns its id (the detail page URL after saving). */
async function createWorkWithPhoto(page: Page, title: string) {
  await page.goto("/admin/works/new");
  await page.getByLabel("제목").fill(title);
  await page.getByLabel("순서").fill("0");
  await page.getByLabel("공개").check();
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/\d+$/);
  const id = Number(new URL(page.url()).pathname.split("/").pop());

  await page.getByLabel("사진 추가").setInputFiles({ name: "site.jpg", mimeType: "image/jpeg", buffer: await photo() });
  await expect(page.locator(".admin-photos__status li", { hasText: "site.jpg" })).toContainText("완료", {
    timeout: 30_000,
  });
  return id;
}

async function deleteWorkFromDetail(page: Page, id: number) {
  await page.goto(`/admin/works/${id}`);
  await page.getByRole("button", { name: "실적 삭제" }).click();
  await page.getByRole("button", { name: "정말 삭제" }).click();
  await expect(page).toHaveURL(/\/admin\/works$/);
}

test("owner creates a work, uploads a photo, and it appears on /portfolio", async ({ page }) => {
  const before = await publicCount(page);
  await loginAsOwner(page);
  const id = await createWorkWithPhoto(page, `${PREFIX}e2e-${Date.now()}`);
  try {
    // The thumbnail lives under works/<id>/ in the public bucket (next/image url-encodes the path).
    await expect
      .poll(async () => {
        await page.goto("/portfolio");
        const srcs = await page.locator(".work__img img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
        return srcs.some((s) => decodeURIComponent(s).includes(`works/${id}/`));
      }, { timeout: 20_000 })
      .toBe(true);
    await expect(page.locator(".work__count strong")).toHaveText(String(before + 1));
  } finally {
    await deleteWorkFromDetail(page, id);
  }
});

test("demo work never appears on /portfolio", async ({ page }) => {
  const before = await publicCount(page);
  await loginAsDemo(page);
  await page.goto("/admin/works");
  await expect(page.getByText("데모 계정의 실적과 사진은 공개 사이트에 나가지 않고 매일 03:00(KST)에 지워집니다.")).toBeVisible();
  const title = `${PREFIX}demo-${Date.now()}`;
  const id = await createWorkWithPhoto(page, title);
  try {
    await page.goto("/portfolio");
    await expect(page.locator(".work__count strong")).toHaveText(String(before));
    const srcs = await page.locator(".work__img img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
    expect(srcs.some((s) => decodeURIComponent(s).includes(`works/${id}/`))).toBe(false);
    await expect(page.getByText(title)).toHaveCount(0);
  } finally {
    await deleteWorkFromDetail(page, id);
  }
});

test("demo cannot edit a seed work", async ({ page }) => {
  await loginAsDemo(page);
  await page.goto("/admin/works");
  await page.locator(".admin-table__link").first().click();
  await expect(page).toHaveURL(/\/admin\/works\/\d+$/);
  // Seed works have no title and the field is required: fill it so the form really reaches the server.
  await page.getByLabel("제목").fill(`${PREFIX}seed-edit`);
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)" })).toBeVisible();
});
