import { expect, test, type Page, type Route } from "@playwright/test";
import { FORBIDDEN, findForbidden } from "./forbidden";

// The API is mocked with page.route: these tests never call the real Render server.
// The build must use the same URL (CI: NEXT_PUBLIC_VISIT_API_URL=http://visit-api.test).
const API = process.env.NEXT_PUBLIC_VISIT_API_URL;
test.skip(!API, "NEXT_PUBLIC_VISIT_API_URL is not set for this build");

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toISOString().slice(0, 10);
};
// Tomorrow 13:00 and 15:00 KST (04:00 / 06:00 UTC): always in the future.
const SLOTS = [
  { id: 7, startsAt: `${day(1)}T04:00:00.000Z`, endsAt: `${day(1)}T05:00:00.000Z`, available: true },
  { id: 8, startsAt: `${day(1)}T06:00:00.000Z`, endsAt: `${day(1)}T07:00:00.000Z`, available: true },
];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "Content-Type, Idempotency-Key" };
const reply = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });

async function mockApi(page: Page, opts: { slots?: (n: number) => Promise<void> | void; booking?: (route: Route) => Promise<void> } = {}) {
  let slotCalls = 0;
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (req.url().endsWith("/slots")) {
      slotCalls++;
      await opts.slots?.(slotCalls);
      return reply(route, 200, { slots: slotCalls > 1 ? SLOTS.map((s) => (s.id === 7 ? { ...s, available: false } : s)) : SLOTS });
    }
    if (req.url().endsWith("/bookings")) {
      if (opts.booking) return opts.booking(route);
      const body = req.postDataJSON();
      return reply(route, 201, { id: 12, ...body, status: "confirmed", createdAt: new Date().toISOString(), cancelledAt: null });
    }
    return route.fallback();
  });
  return { slotCalls: () => slotCalls };
}

async function fillAndSubmit(page: Page) {
  await page.locator(".visit__days .visit__chip:not([disabled])").first().click();
  await page.getByRole("button", { name: "13:00" }).click();
  await page.getByLabel("성함").fill("홍길동");
  await page.getByLabel("연락처").fill("01012345678");
  await page.getByLabel("현장 주소").fill("데모시 포트폴리오동 1");
  await page.getByLabel(/개인정보 수집/).check();
  await page.getByRole("button", { name: "방문 예약하기" }).click();
}

test("the 고객지원 tabs lead to the visit booking page", async ({ page }) => {
  await mockApi(page);
  await page.goto("/contact");
  await page.locator(".sub-tab").getByRole("link", { name: "방문 예약" }).click();
  await expect(page).toHaveURL(/\/contact\/visit$/);
  await expect(page.getByText("포트폴리오 데모입니다. 입력하신 정보는 매일 새벽 4시에 삭제됩니다.")).toBeVisible();
  expect(findForbidden(await page.content(), FORBIDDEN), "real company details on the page").toEqual([]);
});

test("books a visit and shows the confirmation", async ({ page }) => {
  await mockApi(page);
  await page.goto("/contact/visit");
  await fillAndSubmit(page);
  await expect(page.getByText(/13:00 방문 예약이 확정되었습니다\./)).toBeVisible();
  await expect(page.getByText("예약번호 #12")).toBeVisible();
});

test("reloads the times when the slot was just taken", async ({ page }) => {
  const api = await mockApi(page, {
    booking: (route) => reply(route, 409, { error: { code: "SLOT_TAKEN", message: "이미 예약된 시간입니다." } }),
  });
  await page.goto("/contact/visit");
  await fillAndSubmit(page);
  await expect(page.getByText(/다른 시간을 선택해 주세요/)).toBeVisible();
  await expect.poll(api.slotCalls).toBe(2);
  await expect(page.getByRole("button", { name: /13:00/ })).toBeDisabled();
});

test("tells the visitor the server is waking when slots are slow", async ({ page }) => {
  await mockApi(page, { slots: (n) => (n === 1 ? new Promise((r) => setTimeout(r, 4_000)) : undefined) });
  await page.goto("/contact/visit");
  await expect(page.getByText("예약 서버를 준비하고 있어요 (최대 1분)")).toBeVisible();
  await expect(page.locator(".visit__days .visit__chip").first()).toBeVisible({ timeout: 10_000 });
});

test("offers a retry when the slots cannot be loaded", async ({ page }) => {
  let fail = true;
  await mockApi(page);
  // Registered later, so it runs first; fallback() hands over to mockApi.
  await page.route(`${API}/slots`, (route) =>
    fail ? reply(route, 500, { error: { code: "INTERNAL", message: "x" } }) : route.fallback(),
  );
  await page.goto("/contact/visit");
  const retry = page.getByRole("button", { name: "다시 시도" });
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(page.locator(".visit__days .visit__chip").first()).toBeVisible();
});
