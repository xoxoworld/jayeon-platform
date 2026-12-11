import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitApiError } from "@/lib/visit/api";
import { adminVisitMessage, createVisitAdmin, getVisitAdmin, visitApiUrl } from "@/lib/admin/visits";

const session = vi.hoisted(() => ({ current: null as { access_token: string } | null }));
vi.mock("@/lib/auth/admin", () => ({
  requireAdmin: async () => ({ supabase: { auth: { getSession: async () => ({ data: { session: session.current } }) } } }),
}));

const BASE = "https://api.test";
const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("createVisitAdmin", () => {
  it("sends the bearer token and parses bookings", async () => {
    const page = { items: [{ id: 1 }], nextCursor: null };
    fetchMock.mockResolvedValueOnce(json(200, page));
    const api = createVisitAdmin(BASE, "tok");
    expect(await api.listBookings({ status: "confirmed" })).toEqual(page);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/admin/bookings?status=confirmed");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
  });

  it("posts cancel, lists slots, adds slots and deletes a slot", async () => {
    const api = createVisitAdmin(BASE, "tok");
    fetchMock.mockResolvedValueOnce(json(200, { id: 3, status: "cancelled" }));
    expect(await api.cancelBooking(3)).toMatchObject({ id: 3 });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.test/admin/bookings/3/cancel");
    expect(fetchMock.mock.calls[0]![1].method).toBe("POST");

    fetchMock.mockResolvedValueOnce(json(200, { items: [{ id: 9 }] }));
    expect(await api.listSlots()).toEqual([{ id: 9 }]);

    const slots = [{ startsAt: "2026-12-10T01:00:00.000Z", endsAt: "2026-12-10T02:00:00.000Z" }];
    fetchMock.mockResolvedValueOnce(json(201, { created: 1 }));
    expect(await api.addSlots(slots)).toEqual({ created: 1 });
    expect(JSON.parse(fetchMock.mock.calls[2]![1].body)).toEqual({ slots });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.deleteSlot(9)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[3]![1].method).toBe("DELETE");
  });

  it("sends a fresh X-Request-Id on every call so Vercel and API logs can be matched", async () => {
    const api = createVisitAdmin(BASE, "tok");
    fetchMock.mockResolvedValueOnce(json(200, { items: [] })).mockResolvedValueOnce(json(200, { items: [] }));
    await api.listSlots();
    await api.listSlots();
    const ids = fetchMock.mock.calls.map(([, init]) => new Headers(init.headers).get("x-request-id"));
    expect(ids[0]).toMatch(/^jy-[0-9a-f-]{36}$/);
    expect(ids[1]).toMatch(/^jy-[0-9a-f-]{36}$/);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("logs failed calls with the request id and puts it on the error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: "INTERNAL", message: "x" } }));
    const err = await createVisitAdmin(BASE, "t").listBookings({ status: "confirmed" }).catch((e) => e);
    const sent = new Headers(fetchMock.mock.calls[0]![1].headers).get("x-request-id");
    expect(err).toMatchObject({ status: 500, code: "INTERNAL", requestId: sent });
    const entry = JSON.parse(error.mock.calls[0]![0] as string);
    expect(entry).toMatchObject({ level: "error", msg: "visit api call failed", requestId: sent, path: "/admin/bookings", status: 500, code: "INTERNAL" });
    error.mockRestore();
  });

  it("logs 4xx answers as warnings and network failures as errors", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(json(409, { error: { code: "SLOT_HAS_BOOKING", message: "x" } }));
    await createVisitAdmin(BASE, "t").deleteSlot(1).catch(() => {});
    expect(JSON.parse(warn.mock.calls[0]![0] as string)).toMatchObject({ level: "warn", status: 409, path: "/admin/slots/1" });

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const err = await createVisitAdmin(BASE, "t").listSlots().catch((e) => e);
    expect(err).toMatchObject({ code: "NETWORK" });
    expect(err.requestId).toMatch(/^jy-/);
    expect(JSON.parse(error.mock.calls[0]![0] as string)).toMatchObject({ level: "error", status: 0, code: "NETWORK" });
    warn.mockRestore();
    error.mockRestore();
  });

  it("throws VisitApiError on an error response", async () => {
    fetchMock.mockResolvedValueOnce(json(404, { error: { code: "BOOKING_NOT_FOUND", message: "x" } }));
    await expect(createVisitAdmin(BASE, "t").cancelBooking(1)).rejects.toMatchObject({ status: 404, code: "BOOKING_NOT_FOUND" });
  });
});

describe("adminVisitMessage", () => {
  const RELOGIN = "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  const RETRY = "예약 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const e = (status: number, code: string, msg = "API 메시지") => new VisitApiError(status, code, msg);

  it.each([
    [e(401, "UNAUTHORIZED"), { kind: "relogin", text: RELOGIN }],
    [e(403, "FORBIDDEN"), { kind: "relogin", text: RELOGIN }],
    [e(0, "TIMEOUT"), { kind: "retry", text: RETRY }],
    [e(0, "NETWORK"), { kind: "retry", text: RETRY }],
    [e(503, "X"), { kind: "retry", text: RETRY }],
    [e(404, "BOOKING_NOT_FOUND"), { kind: "message", text: "없는 예약입니다." }],
    [e(409, "SLOT_HAS_BOOKING"), { kind: "message", text: "API 메시지" }],
    [e(429, "DEMO_QUOTA"), { kind: "message", text: "API 메시지" }],
    [e(422, "SLOT_IN_PAST"), { kind: "message", text: "API 메시지" }],
  ])("maps %j", (err, expected) => {
    expect(adminVisitMessage(err)).toEqual(expected);
  });
});

describe("visitApiUrl", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("ignores a blank VISIT_API_URL and strips trailing slashes", () => {
    vi.stubEnv("VISIT_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VISIT_API_URL", "https://api.test/");
    expect(visitApiUrl()).toBe("https://api.test");
  });
  it("is null when nothing is set", () => {
    vi.stubEnv("VISIT_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VISIT_API_URL", "");
    expect(visitApiUrl()).toBeNull();
  });
});

describe("getVisitAdmin", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("rejects with 401 when the session has no access_token", async () => {
    vi.stubEnv("VISIT_API_URL", "https://api.test");
    session.current = null;
    await expect(getVisitAdmin()).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
  });
  it("returns null when the URL is not configured", async () => {
    vi.stubEnv("VISIT_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VISIT_API_URL", "");
    expect(await getVisitAdmin()).toBeNull();
  });
});

describe("createVisitAdmin notificationSummary", () => {
  it("fetches the notification summary with the bearer token", async () => {
    const body = { enabled: true, dailyCap: 50, today: { sent: 1, pending: 0, failed: 0, skipped: 0 }, remainingToday: 49 };
    fetchMock.mockResolvedValueOnce(json(200, body));
    expect(await createVisitAdmin(BASE, "tok").notificationSummary()).toEqual(body);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/admin/notifications/summary");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
  });
});
