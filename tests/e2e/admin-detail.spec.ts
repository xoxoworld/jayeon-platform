import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { loginAsDemo } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const service = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
const RUN = Date.now().toString(36);
const NOTE = `e2e 메모 ${RUN}`;
const startedAt = new Date().toISOString();
let touchedId: string | null = null;

// These tests change seed data: run them in order, and put the inquiry back afterwards
// (status 'new', no notes from this run) so other specs and later runs see the seed state.
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  if (!service || !touchedId) return;
  await service.from("inquiries").update({ status: "new" }).eq("id", touchedId);
  await service.from("inquiry_notes").delete().eq("inquiry_id", touchedId).gte("created_at", startedAt);
});

test.beforeEach(async ({ page }) => {
  await loginAsDemo(page);
});

async function openFirstNewInquiry(page: import("@playwright/test").Page) {
  await page.goto("/admin/inquiries?status=new");
  await page.locator(".admin-table__link:visible").first().click();
  await expect(page).toHaveURL(/\/admin\/inquiries\/[0-9a-f-]{36}$/);
  touchedId = page.url().split("/").pop()!;
}

test("changing the status adds a status entry to the timeline", async ({ page }) => {
  await openFirstNewInquiry(page);
  // By id: the hidden (Activity-preserved) list page also has a "상태" select.
  await page.locator("select#status").selectOption("consulting");
  await page.getByRole("button", { name: "상태 변경" }).click();
  await expect(page.getByText("상태를 변경했습니다.")).toBeVisible();
  await expect(page.locator(".admin-timeline__item").first()).toContainText("상태 변경: 접수 → 상담 중");
});

test("an added note appears at the top of the timeline", async ({ page }) => {
  await page.goto(`/admin/inquiries/${touchedId}`);
  await page.getByPlaceholder("상담 메모를 남겨 주세요").fill(NOTE);
  await page.getByRole("button", { name: "메모 추가" }).click();
  await expect(page.locator(".admin-timeline__item").first()).toContainText(NOTE);
  await expect(page.getByPlaceholder("상담 메모를 남겨 주세요")).toHaveValue("");
});

test("deleting as demo shows the DB-blocked message and keeps the inquiry", async ({ page }) => {
  await page.goto(`/admin/inquiries/${touchedId}`);
  await page.getByRole("button", { name: "문의 삭제" }).click();
  await expect(page.locator(".admin-controls").getByRole("alert")).toHaveText(
    "데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)",
  );
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("문의를 찾을 수 없습니다");
});

test("a malformed id shows not found", async ({ page }) => {
  await page.goto("/admin/inquiries/not-a-uuid");
  await expect(page.getByRole("heading", { name: "문의를 찾을 수 없습니다" })).toBeVisible();
});

test("the demo account cannot open a public inquiry by id", async ({ page }) => {
  test.skip(!service, "needs SUPABASE_SERVICE_ROLE_KEY");
  const { data } = await service!
    .from("inquiries")
    .insert({ source: "public", name: `__test__det-${RUN}`, phone: "010-0000-0000", detail: "데모에게 숨겨진 문의입니다." })
    .select("id")
    .single();
  try {
    await page.goto(`/admin/inquiries/${data!.id}`);
    await expect(page.getByRole("heading", { name: "문의를 찾을 수 없습니다" })).toBeVisible();
  } finally {
    await service!.from("inquiries").delete().eq("id", data!.id);
  }
});
