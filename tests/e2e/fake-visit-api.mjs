// In-memory stand-in for visit-booking-api's admin endpoints, for Playwright only.
// The Next server calls the API (page.route can't reach it), so playwright.config.ts starts this
// and points VISIT_API_URL here. It checks that a bearer token is present, not what it says.
//
// Test control: POST /__control { delayMs?: number; failStatus?: number; failAddStatus?: number; failSummaryStatus?: number; reset?: true }
//   delayMs       — wait before answering every /admin request (sleeping Render instance)
//   failStatus    — answer every /admin request with this status and an API-shaped error body
//   failAddStatus — same, but only for POST /admin/slots (e.g. 429 DEMO_QUOTA while the slot list still loads)
//   failSummaryStatus — same, but only for GET /admin/notifications/summary (the list must still load)
//   reset      — restore the data and clear delayMs / failStatus (applied before the other fields)
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_VISIT_API_PORT ?? 4100);
const HOUR = 3_600_000;
const PAGE_SIZE = 20;

const ERRORS = {
  400: ["VALIDATION_FAILED", "요청 값이 올바르지 않습니다."],
  401: ["UNAUTHORIZED", "로그인이 필요합니다."],
  403: ["FORBIDDEN", "권한이 없습니다. 다시 로그인해 주세요."],
  404: ["NOT_FOUND", "없는 경로입니다."],
  409: ["SLOT_HAS_BOOKING", "예약 기록이 있는 시간은 삭제할 수 없습니다."],
  429: ["DEMO_QUOTA", "데모 계정은 시간을 최대 20개까지만 추가할 수 있습니다."],
};

/**
 * Seed bookings at 10:00 KST (= 01:00Z) on days 1..6 after today (KST), so they stay inside the API's
 * now..+14 days window on any date. `day` is the offset in days; tests derive the expected label the same way.
 */
const SEED = [
  { customerName: "김민수", phone: "010-0000-0001", address: "경기도 화성시 동탄대로 100", memo: "창고 지붕 누수", day: 1, notification: { status: "sent", attempts: 1 } },
  { customerName: "이서연", phone: "010-0000-0002", address: "경기도 평택시 중앙로 25", memo: null, day: 2, notification: { status: "sent", attempts: 1 } },
  { customerName: "박준호", phone: "010-0000-0003", address: "충청남도 천안시 서북구 공원로 8", memo: "외벽 균열 확인 요청", day: 4, notification: { status: "pending", attempts: 2, lastError: "503 Service Unavailable" } },
  { customerName: "최지은", phone: "010-0000-0004", address: "경기도 안성시 시청길 3", memo: "공장 증축 견적", day: 5, notification: { status: "failed", attempts: 1, lastError: "422 validation_error" } },
  { customerName: "정우진", phone: "010-0000-0005", address: "경기도 오산시 오산로 77", memo: "일정이 바뀌어 취소", day: 6, cancelled: true, notification: { status: "sent", attempts: 1 } },
];

/** 01:00Z on the KST calendar date `days` from now (10:00 KST), or `hourUtc` o'clock UTC. */
const kstDayAt = (days, hourUtc = 1) => {
  const k = new Date(Date.now() + 9 * HOUR);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + days, hourUtc)).toISOString();
};

let state;
function reset() {
  const slots = [];
  const bookings = [];
  let slotId = 0;
  SEED.forEach((s, i) => {
    const startsAt = kstDayAt(s.day);
    const slot = { id: ++slotId, startsAt, endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(), source: "admin" };
    slots.push(slot);
    bookings.push({
      id: i + 1,
      slotId: slot.id,
      customerName: s.customerName,
      phone: s.phone,
      address: s.address,
      memo: s.memo,
      status: s.cancelled ? "cancelled" : "confirmed",
      createdAt: "2026-12-08T00:00:00.000Z",
      cancelledAt: s.cancelled ? "2026-12-08T05:02:00.000Z" : null,
      source: "seed",
      cancelledBy: null,
      notification: {
        status: s.notification.status,
        attempts: s.notification.attempts,
        lastError: s.notification.lastError ?? null,
        sentAt: s.notification.status === "sent" ? "2026-12-08T00:00:05.000Z" : null,
      },
    });
  });
  // A few empty slots from tomorrow (KST 13:00 = 04:00Z), so the slot screen has something deletable.
  for (let day = 1; day <= 3; day++) {
    const startsAt = kstDayAt(day, 4);
    slots.push({ id: ++slotId, startsAt, endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(), source: "admin" });
  }
  state = { slots, bookings, nextSlotId: slotId + 1, delayMs: 0, failStatus: 0, failAddStatus: 0, failSummaryStatus: 0 };
}
reset();

const send = (res, status, body) => {
  res.writeHead(status, body === undefined ? {} : { "Content-Type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};
const error = (res, status, code, message) => {
  const [c, m] = ERRORS[status] ?? ["INTERNAL", "서버 오류입니다."];
  send(res, status, { error: { code: code ?? c, message: message ?? m } });
};
const readJson = async (req) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null;
  }
};

const withSlot = (b) => {
  const slot = state.slots.find((s) => s.id === b.slotId);
  return { ...b, startsAt: slot.startsAt, endsAt: slot.endsAt };
};
// Opaque like the real API's cursor: base64url of the last id seen.
const encodeCursor = (id) => Buffer.from(JSON.stringify({ id })).toString("base64url");
const decodeCursor = (c) => {
  try {
    return JSON.parse(Buffer.from(c, "base64url").toString("utf8")).id;
  } catch {
    return null;
  }
};

async function admin(req, res, url) {
  const path = url.pathname;
  if (req.method === "GET" && path === "/admin/bookings") {
    const status = url.searchParams.get("status");
    const cursor = url.searchParams.get("cursor");
    const before = cursor ? decodeCursor(cursor) : null;
    if (cursor && !Number.isInteger(before)) return error(res, 400, "INVALID_CURSOR", "cursor 값이 올바르지 않습니다.");
    const rows = state.bookings
      .filter((b) => (!status || b.status === status) && (before === null || b.id < before))
      .sort((a, b) => b.id - a.id);
    const items = rows.slice(0, PAGE_SIZE);
    return send(res, 200, {
      items: items.map(withSlot),
      nextCursor: rows.length > PAGE_SIZE ? encodeCursor(items.at(-1).id) : null,
    });
  }
  if (req.method === "GET" && path === "/admin/notifications/summary") {
    if (state.failSummaryStatus) return error(res, state.failSummaryStatus);
    return send(res, 200, { enabled: true, dailyCap: 50, today: { sent: 3, pending: 1, failed: 1, skipped: 0 }, remainingToday: 47 });
  }
  let m = path.match(/^\/admin\/bookings\/(\d+)\/cancel$/);
  if (req.method === "POST" && m) {
    const booking = state.bookings.find((b) => b.id === Number(m[1]));
    if (!booking) return error(res, 404, "BOOKING_NOT_FOUND", "없는 예약입니다.");
    if (booking.status === "confirmed") {
      booking.status = "cancelled";
      booking.cancelledAt = new Date().toISOString();
      booking.cancelledBy = "fake-actor";
    }
    return send(res, 200, withSlot(booking));
  }
  if (req.method === "GET" && path === "/admin/slots") {
    // Like the real API: the confirmed booking if any, else the latest one.
    const rank = (b) => (b.status === "confirmed" ? 0 : 1);
    // Like the real API: starts_at within from..to, defaulting to now..+14 days.
    const from = url.searchParams.get("from") ? Date.parse(url.searchParams.get("from")) : Date.now();
    const to = url.searchParams.get("to") ? Date.parse(url.searchParams.get("to")) : from + 14 * 24 * HOUR;
    const items = state.slots
      .filter((s) => Date.parse(s.startsAt) >= from && Date.parse(s.startsAt) < to)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((s) => {
        const b = state.bookings.filter((x) => x.slotId === s.id).sort((x, y) => rank(x) - rank(y) || y.id - x.id)[0];
        return { ...s, booking: b ? { id: b.id, status: b.status } : null };
      });
    return send(res, 200, { items });
  }
  if (req.method === "POST" && path === "/admin/slots") {
    if (state.failAddStatus) return error(res, state.failAddStatus);
    const body = await readJson(req);
    const slots = body?.slots;
    if (!Array.isArray(slots) || !slots.length || slots.some((s) => !Date.parse(s?.startsAt) || !Date.parse(s?.endsAt))) {
      return error(res, 400);
    }
    let created = 0;
    for (const s of slots) {
      const startsAt = new Date(s.startsAt).toISOString();
      if (state.slots.some((x) => x.startsAt === startsAt)) continue;
      state.slots.push({ id: state.nextSlotId++, startsAt, endsAt: new Date(s.endsAt).toISOString(), source: "demo" });
      created++;
    }
    return send(res, 201, { created });
  }
  m = path.match(/^\/admin\/slots\/(\d+)$/);
  if (req.method === "DELETE" && m) {
    const id = Number(m[1]);
    const i = state.slots.findIndex((s) => s.id === id);
    if (i < 0) return error(res, 404, "SLOT_NOT_FOUND", "없는 시간입니다.");
    if (state.bookings.some((b) => b.slotId === id)) return error(res, 409);
    state.slots.splice(i, 1);
    return send(res, 204);
  }
  return error(res, 404);
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/" || url.pathname === "/health") return send(res, 200, { ok: true });
    if (req.method === "POST" && url.pathname === "/__control") {
      const body = (await readJson(req)) ?? {};
      if (body.reset) reset();
      if (body.delayMs !== undefined) state.delayMs = Number(body.delayMs) || 0;
      if (body.failStatus !== undefined) state.failStatus = Number(body.failStatus) || 0;
      if (body.failAddStatus !== undefined) state.failAddStatus = Number(body.failAddStatus) || 0;
      if (body.failSummaryStatus !== undefined) state.failSummaryStatus = Number(body.failSummaryStatus) || 0;
      return send(res, 200, {
        delayMs: state.delayMs,
        failStatus: state.failStatus,
        failAddStatus: state.failAddStatus,
        failSummaryStatus: state.failSummaryStatus,
      });
    }
    if (!url.pathname.startsWith("/admin/")) return error(res, 404);
    if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs));
    if (!/^Bearer \S+$/.test(req.headers.authorization ?? "")) return error(res, 401);
    if (state.failStatus) return error(res, state.failStatus);
    await admin(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) error(res, 500);
  }
}).listen(PORT, () => console.log(`fake visit API on http://localhost:${PORT}`));
