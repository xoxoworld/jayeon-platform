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
  // A seed work: skip any leftover demo-only row so this can't pass vacuously.
  await page.locator("tbody tr").filter({ hasNotText: "데모 전용" }).first().getByRole("link").click();
  await expect(page).toHaveURL(/\/admin\/works\/\d+$/);
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)" })).toBeVisible();
});

test("owner saves region, status, summary and featured, and the edit page keeps them", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/admin/works/new");
  await page.getByLabel("제목").fill(`${PREFIX}details-${Date.now()}`);
  const region = page.locator("select[name=region_code]");
  const regionValue = await region.locator("optgroup option").first().getAttribute("value");
  await region.selectOption(regionValue!);
  await page.getByLabel("진행중").check();
  await expect(page.getByLabel("준공일")).toBeDisabled();
  await page.getByLabel("착공일").fill("2026-03-01");
  await page.getByLabel("현장 규모").fill("연면적 1,200㎡");
  await page.getByLabel("발주처").selectOption("company");
  await page.getByLabel("소개").fill("테스트 소개 문구");
  await page.getByLabel("대표 실적").check();
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page).toHaveURL(/\/admin\/works\/\d+$/);
  const id = Number(new URL(page.url()).pathname.split("/").pop());
  // The previous (new-work) route can stay mounted but hidden after the redirect.
  const form = page.locator("form.admin-work-form:visible");
  try {
    await expect(form.locator("select[name=region_code]")).toHaveValue(regionValue!);
    await expect(form.getByLabel("진행중")).toBeChecked();
    await expect(form.getByLabel("준공일")).toBeDisabled();
    await expect(form.getByLabel("착공일")).toHaveValue("2026-03-01");
    await expect(form.getByLabel("현장 규모")).toHaveValue("연면적 1,200㎡");
    await expect(form.getByLabel("발주처")).toHaveValue("company");
    await expect(form.getByLabel("소개")).toHaveValue("테스트 소개 문구");
    await expect(form.getByLabel("대표 실적")).toBeChecked();
  } finally {
    await deleteWorkFromDetail(page, id);
  }
});
