import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { FORBIDDEN, findForbidden } from "./forbidden";

// inquiries.name ≤ 30 chars. Removed in afterAll (and by cleanupFixtures as a fallback).
const E2E_NAME = `__test__e2e-${Date.now().toString(36)}`;

test.afterAll(async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  await createClient(url, key, { auth: { persistSession: false } }).from("inquiries").delete().eq("name", E2E_NAME);
});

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

test("submitting the contact form shows the success message", async ({ page }) => {
  await page.goto("/contact");
  const form = page.locator(".contact__form");
  await expect(form).toContainText("포트폴리오 데모 사이트입니다. 실제 정보를 입력하지 마세요.");
  await expect(page.locator("#fType option")).toHaveCount(7); // placeholder + 6 fields
  const html = await page.content();
  expect(findForbidden(html, FORBIDDEN), "real company details on the page").toEqual([]);
  expect(html).not.toContain("web3forms");

  await page.getByLabel("성함").fill(E2E_NAME);
  await page.getByLabel("연락처").fill("01000000000");
  await page.getByLabel("공사 분야").selectOption("etc");
  await page.getByLabel("공사 내용").fill("E2E 테스트 문의입니다. 무시해 주세요.");
  await page.getByLabel(/개인정보 수집/).check();
  await form.getByRole("button", { name: "문의하기" }).click();
  await expect(page.getByRole("status")).toContainText("문의가 접수되었습니다");
  await expect(page.getByLabel("성함")).toHaveValue("");
});

test("phone input auto-inserts hyphens", async ({ page }) => {
  await page.goto("/contact");
  await page.locator("#fPhone").pressSequentially("01012345678");
  await expect(page.locator("#fPhone")).toHaveValue("010-1234-5678");
});
