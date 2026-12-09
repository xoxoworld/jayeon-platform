import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { loginAsDemo, loginAsOwner } from "./helpers";

// These tests edit the live stats and add/delete FAQs; chromium (contact.spec.ts counts seed FAQs) runs first, see playwright.config.ts.
test.describe.configure({ mode: "serial" });

const PREFIX = "__test__";
const seedFaqs: unknown[] = JSON.parse(readFileSync("supabase/seed/faqs.json", "utf8"));
const DEMO_NOTICE = "데모 계정의 FAQ와 숫자는 공개 사이트에 나가지 않고 매일 03:00(KST)에 되돌려집니다.";

/** Sets the `projects` stat on /admin/settings and returns the value it had before. */
async function setProjectsStat(page: Page, value: string) {
  await page.goto("/admin/settings");
  const input = page.getByLabel("projects 값");
  const before = await input.inputValue();
  await input.fill(value);
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  return before;
}

async function addFaq(page: Page, question: string) {
  await page.goto("/admin/faqs");
  await page.getByRole("button", { name: "+ FAQ 추가" }).click();
  await page.getByLabel("질문").fill(question);
  await page.getByLabel("답변").fill("E2E 테스트 답변입니다.");
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("cell", { name: question })).toBeVisible();
}

async function deleteFaq(page: Page, question: string) {
  await page.goto("/admin/faqs");
  const row = page.getByRole("row").filter({ hasText: question });
  await row.getByRole("button", { name: "삭제", exact: true }).click();
  await row.getByRole("button", { name: "정말 삭제" }).click();
  await expect(page.getByRole("cell", { name: question })).toHaveCount(0);
}

const publicFaq = (page: Page, question: string) => page.locator(".faq__q", { hasText: question });

test("owner stat change appears on the main page", async ({ page }) => {
  await loginAsOwner(page);
  const newValue = "987";
  const original = await setProjectsStat(page, newValue);
  try {
    await expect
      .poll(async () => {
        await page.goto("/");
        return page.locator(`.main-stats__num .js-count[data-count="${newValue}"]`).count();
      }, { timeout: 20_000 })
      .toBe(1);
  } finally {
    await setProjectsStat(page, original);
  }
  await page.goto("/");
  await expect(page.locator(`.main-stats__num .js-count[data-count="${original}"]`).first()).toBeAttached();
  await expect(page.locator(`.main-stats__num .js-count[data-count="${newValue}"]`)).toHaveCount(0);
});

test("owner faq appears on /contact/faq", async ({ page }) => {
  const question = `${PREFIX}owner-faq-${Date.now()}`;
  await loginAsOwner(page);
  await addFaq(page, question);
  try {
    await expect
      .poll(async () => {
        await page.goto("/contact/faq");
        return publicFaq(page, question).count();
      }, { timeout: 20_000 })
      .toBe(1);
  } finally {
    await deleteFaq(page, question);
  }
  await page.goto("/contact/faq");
  await expect(publicFaq(page, question)).toHaveCount(0);
  await expect(page.locator(".faq__q")).toHaveCount(seedFaqs.length);
});

test("demo changes stay off the public site", async ({ page, browser }) => {
  await page.goto("/");
  const publicBefore = await page.locator(".main-stats__num .js-count").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.count));
  await loginAsDemo(page);

  await page.goto("/admin/settings");
  await expect(page.getByText(DEMO_NOTICE)).toBeVisible();
  const newValue = "876";
  const original = await setProjectsStat(page, newValue);
  const question = `${PREFIX}demo-faq-${Date.now()}`;
  try {
    await addFaq(page, question);
    await expect(page.getByText(DEMO_NOTICE)).toBeVisible();

    // Visible in the admin screens...
    await page.goto("/admin/settings");
    await expect(page.getByLabel("projects 값")).toHaveValue(newValue);

    // Have the owner save the settings once (unchanged values) so the public cache is invalidated;
    // otherwise a stale cached page would make the check below pass trivially.
    const ownerContext = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    try {
      const ownerPage = await ownerContext.newPage();
      await loginAsOwner(ownerPage);
      await ownerPage.goto("/admin/settings");
      await ownerPage.getByRole("button", { name: "저장" }).click();
      await expect(ownerPage.getByRole("status")).toBeVisible();
    } finally {
      await ownerContext.close();
    }

    // ...but not on the public site.
    await page.goto("/");
    const publicAfter = await page.locator(".main-stats__num .js-count").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.count));
    expect(publicAfter).toEqual(publicBefore);
    expect(publicAfter).not.toContain(newValue);
    await page.goto("/contact/faq");
    await expect(publicFaq(page, question)).toHaveCount(0);
    await expect(page.locator(".faq__q")).toHaveCount(seedFaqs.length);
  } finally {
    await deleteFaq(page, question);
    await setProjectsStat(page, original);
  }
});

// The E2E seed has no staff account (only owner and demo), so this is covered by the integration tests,
// the same call admin-works.spec.ts made for staff.
test.skip("staff cannot delete a faq", () => {});

test("logged-in owner still sees public FAQ and stats", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/contact/faq");
  await expect(page.locator(".faq__q")).toHaveCount(seedFaqs.length);
  await page.goto("/");
  await expect(page.locator(".main-stats__item")).toHaveCount(4);
});
