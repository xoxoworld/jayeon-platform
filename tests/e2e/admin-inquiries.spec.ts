import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { loginAsDemo } from "./helpers";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const service = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
const PUBLIC_NAME = `__test__pub-${Date.now().toString(36)}`;

test.beforeAll(async () => {
  await service?.from("inquiries").insert({
    source: "public",
    name: PUBLIC_NAME,
    phone: "010-0000-0000",
    detail: "데모 계정에 보이면 안 되는 문의입니다.",
  });
});

test.afterAll(async () => {
  await service?.from("inquiries").delete().eq("name", PUBLIC_NAME);
});

test.beforeEach(async ({ page }) => {
  await loginAsDemo(page);
});

test("dashboard shows four status cards summing to the 12 seed inquiries", async ({ page }) => {
  let sum = 0;
  for (const s of ["new", "consulting", "contracted", "closed"]) {
    sum += Number(await page.getByTestId(`count-${s}`).textContent());
  }
  expect(sum).toBe(12);
  await expect(page.locator(".admin-bars__item")).toHaveCount(7);
});

test("a status card links to the filtered list", async ({ page }) => {
  await page.locator(".admin-card--closed").click();
  await expect(page).toHaveURL(/status=closed/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("문의");
  // cacheComponents keeps the previous route mounted but hidden (Activity): count visible rows only.
  const badges = page.locator(".admin-table .admin-status:visible");
  await expect(badges).toHaveCount(3);
  await expect(badges.filter({ hasNotText: "종료" })).toHaveCount(0);
});

test("a search with filter syntax characters shows the empty state, not an error", async ({ page }) => {
  await page.goto("/admin/inquiries?q=" + encodeURIComponent("zz,(%*"));
  await expect(page.getByText("조건에 맞는 문의가 없습니다.")).toBeVisible();
});

test("a page past the end renders the last page", async ({ page }) => {
  await page.goto("/admin/inquiries?page=999");
  await expect(page.locator(".admin-table tbody tr")).toHaveCount(12);
});

test("public inquiries are not listed for the demo account", async ({ page }) => {
  test.skip(!service, "needs SUPABASE_SERVICE_ROLE_KEY");
  await page.goto("/admin/inquiries?q=" + encodeURIComponent(PUBLIC_NAME));
  await expect(page.getByText("조건에 맞는 문의가 없습니다.")).toBeVisible();
});
