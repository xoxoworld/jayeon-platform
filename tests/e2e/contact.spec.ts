import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FORBIDDEN, findForbidden } from "./forbidden";

const faqs: unknown[] = JSON.parse(readFileSync("supabase/seed/faqs.json", "utf8"));

test("FAQ lists seeded questions and expands on click", async ({ page }) => {
  await page.goto("/contact/faq");
  const questions = page.locator(".faq__list .faq__q");
  await expect(questions).toHaveCount(faqs.length);
  const second = questions.nth(1);
  await expect(second).toHaveAttribute("aria-expanded", "false");
  await second.click();
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(`#${await second.getAttribute("aria-controls")}`)).toBeVisible();
});

test("contact form shows the demo notice and is disabled", async ({ page }) => {
  await page.goto("/contact");
  const form = page.locator(".contact__form");
  await expect(form).toContainText("포트폴리오 데모 사이트입니다. 실제 정보를 입력하지 마세요.");
  await expect(form.getByRole("button", { name: "문의하기" })).toBeDisabled();
  await expect(form).toContainText("온라인 접수 준비 중입니다.");
  await expect(form).toContainText("000-0000-0000");
  await expect(page.locator("#fType option")).toHaveCount(7); // placeholder + 6 fields
  const html = await page.content();
  expect(findForbidden(html, FORBIDDEN), "real company details on the page").toEqual([]);
  expect(html).not.toContain("web3forms");
});

test("phone input auto-inserts hyphens", async ({ page }) => {
  await page.goto("/contact");
  await page.locator("#fPhone").pressSequentially("01012345678");
  await expect(page.locator("#fPhone")).toHaveValue("010-1234-5678");
});
