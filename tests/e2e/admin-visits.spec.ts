import { expect, test, type Page } from "@playwright/test";
import { formatKstVisit } from "../../lib/admin/format";
import { loginAsDemo } from "./helpers";

// The Next server calls the visit API, so page.route can't mock it: playwright.config.ts starts
// tests/e2e/fake-visit-api.mjs and points VISIT_API_URL at it.
const FAKE_API = "http://localhost:4100";

async function control(body: { delayMs?: number; failStatus?: number; failAddStatus?: number; failSummaryStatus?: number; reset?: true }) {
  const res = await fetch(`${FAKE_API}/__control`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(res.ok).toBe(true);
}

// One fake API shared by every test in this file: run them one at a time, in order.
test.describe.configure({ mode: "default" });

test.beforeEach(async ({ page }) => {
  await control({ reset: true });
  await loginAsDemo(page);
});

const bookingRow = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });

test("lists bookings in KST with a demo note", async ({ page }) => {
  await page.getByRole("navigation", { name: "관리자 메뉴" }).getByRole("link", { name: "방문 예약" }).click();
  await expect(page).toHaveURL(/\/admin\/visits$/);
  await expect(page.getByRole("heading", { level: 1, name: "방문 예약" })).toBeVisible();
  await expect(page.getByText("데모 계정은 시드 예약만 보입니다. 매일 04:00에 초기화됩니다")).toBeVisible();
  await expect(page.getByText("알림 상태는 예시입니다")).toBeVisible();
  // The fake seeds 김민수 at 01:00Z (10:00 in Seoul) on tomorrow's KST date; format it the way the page does.
  const first = new Date(Date.now() + 9 * 3_600_000);
  const expected = formatKstVisit(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate() + 1, 1)).toISOString());
  expect(expected).toMatch(/ 10:00$/);
  await expect(bookingRow(page, "김민수")).toContainText(expected);
  await expect(bookingRow(page, "정우진")).toContainText("취소됨");
});

test("shows notification status per booking", async ({ page }) => {
  await page.goto("/admin/visits");
  await expect(bookingRow(page, "김민수")).toContainText("발송됨");
  const retrying = bookingRow(page, "박준호");
  await expect(retrying).toContainText("재시도 2회");
  await expect(retrying).toContainText("503 Service Unavailable");
  await expect(bookingRow(page, "최지은")).toContainText("실패");
});

test("shows today's notification summary", async ({ page }) => {
  await page.goto("/admin/visits");
  await expect(page.getByText("오늘 알림: 발송 3 · 대기 1 · 실패 1 · 건너뜀 0 · 남은 한도 47/50")).toBeVisible();
});

test("keeps the list when the summary fails", async ({ page }) => {
  const summary = page.getByText("오늘 알림:");
  // Control: without the failure the summary is there, so its absence below is meaningful.
  await page.goto("/admin/visits");
  await expect(bookingRow(page, "김민수")).toBeVisible();
  await expect(summary).toBeVisible();

  await control({ failSummaryStatus: 503 });
  await page.goto("/admin/visits");
  await expect(bookingRow(page, "김민수")).toBeVisible();
  // Both Suspense boundaries stream on their own: let the page finish before asserting absence.
  await page.waitForLoadState("networkidle");
  await expect(summary).toHaveCount(0);
  await expect(bookingRow(page, "박준호")).toBeVisible();
});

test("cancels after a second confirming click", async ({ page }) => {
  await page.goto("/admin/visits");
  const row = bookingRow(page, "이서연");
  await expect(row).toContainText("확정");
  await row.getByRole("button", { name: "취소", exact: true }).click();
  const confirm = row.getByRole("button", { name: "정말 취소" });
  await expect(confirm).toBeVisible();
  await confirm.click();
  await expect(row).toContainText("취소됨");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("shows the wake-up message while the API is slow", async ({ page }) => {
  await control({ delayMs: 5000 });
  // "commit": don't wait for the streamed page to finish, or the fallback is already gone.
  await page.goto("/admin/visits", { waitUntil: "commit" });
  await expect(page.getByText("예약 서버를 깨우는 중입니다 (최대 1분)")).toBeVisible();
  await expect(bookingRow(page, "김민수")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("예약 서버를 깨우는 중입니다 (최대 1분)")).toHaveCount(0);
});

test("offers retry when the API fails", async ({ page }) => {
  await control({ failStatus: 503 });
  await page.goto("/admin/visits");
  const retry = page.getByRole("link", { name: "다시 시도" });
  await expect(retry).toBeVisible();
  await expect(bookingRow(page, "김민수")).toHaveCount(0);
  await control({ reset: true });
  await retry.click();
  await expect(bookingRow(page, "김민수")).toBeVisible();
});

test("asks to log in again on 401", async ({ page }) => {
  await control({ failStatus: 401 });
  await page.goto("/admin/visits");
  const notice = page.getByRole("alert").filter({ hasText: "로그인이 만료되었습니다" });
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "로그아웃" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});

/** KST calendar date `days` from now, as YYYY-MM-DD (the add form only accepts the next 14 days). */
const kstDate = (days: number) => new Date(Date.now() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

test("adds and deletes a demo slot", async ({ page }) => {
  await page.goto("/admin/visits");
  await page.getByRole("navigation", { name: "예약 화면" }).getByRole("link", { name: "시간 관리" }).click();
  await expect(page).toHaveURL(/\/admin\/visits\/slots$/);

  const DAY = kstDate(10); // inside the 14-day window, clear of the fake's seed slots
  await page.getByLabel("날짜").fill(DAY);
  await page.getByLabel("시작 시각").fill("10:00");
  await page.getByLabel("길이").selectOption("60");
  await page.getByRole("button", { name: "추가" }).click();
  await expect(page.getByText("시간 1개를 추가했습니다.")).toBeVisible();

  // Grouped by KST date; the new slot is a demo slot, so the demo account may delete it.
  const day = page.getByRole("region", { name: DAY });
  const slot = day.getByRole("listitem").filter({ hasText: "10:00–11:00" });
  await expect(slot).toContainText("비어 있음");
  await slot.getByRole("button", { name: "삭제", exact: true }).click();
  await slot.getByRole("button", { name: "정말 삭제" }).click();
  await expect(page.getByRole("region", { name: new RegExp(DAY) })).toHaveCount(0);
});

test("hides delete on admin slots for the demo account", async ({ page }) => {
  await page.goto("/admin/visits/slots");
  // Seed slots are source "admin" (some booked, some empty): none of them get a delete button.
  await expect(page.getByText("비어 있음").first()).toBeVisible();
  await expect(page.getByText("예약됨").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "삭제" })).toHaveCount(0);
});

test("shows the API message when the demo quota is hit", async ({ page }) => {
  await page.goto("/admin/visits/slots");
  await control({ failAddStatus: 429 });
  await page.getByLabel("날짜").fill(kstDate(2));
  await page.getByLabel("시작 시각").fill("10:00");
  await page.getByLabel("길이").selectOption("90");
  await page.getByRole("button", { name: "추가" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "데모 계정은 시간을 최대 20개까지만 추가할 수 있습니다." })).toBeVisible();
  // The form keeps what was typed after an error.
  await expect(page.getByLabel("날짜")).toHaveValue(kstDate(2));
  await expect(page.getByLabel("시작 시각")).toHaveValue("10:00");
  await expect(page.getByLabel("길이")).toHaveValue("90");
});

test("limits the add form to the next 14 days", async ({ page }) => {
  await page.goto("/admin/visits/slots");
  await expect(page.getByRole("heading", { name: "예약 가능 시간 (앞으로 14일)" })).toBeVisible();
  await expect(page.getByLabel("날짜")).toHaveAttribute("min", kstDate(0));
  await expect(page.getByLabel("날짜")).toHaveAttribute("max", kstDate(13));
});
