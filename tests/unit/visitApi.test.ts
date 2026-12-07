import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBooking, fetchSlots, VisitApiError } from "@/lib/visit/api";
import { describeError } from "@/lib/visit/errors";

const BASE = "https://visit-api.test";
const fetchMock = vi.fn();
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const input = { slotId: 7, customerName: "홍길동", phone: "010-1234-5678", address: "경기도 화성시 1" };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function caught(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e as VisitApiError;
  }
  throw new Error("expected a rejection");
}

describe("fetchSlots", () => {
  it("returns the slots array from GET /slots", async () => {
    const slots = [{ id: 1, startsAt: "2026-12-10T01:00:00.000Z", endsAt: "2026-12-10T02:00:00.000Z", available: true }];
    fetchMock.mockResolvedValueOnce(json(200, { slots }));
    expect(await fetchSlots(BASE)).toEqual(slots);
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}/slots`);
  });

  it("turns a fetch rejection into NETWORK", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await caught(fetchSlots(BASE))).toMatchObject({ status: 0, code: "NETWORK" });
  });

  it("gives up with TIMEOUT when the server never answers", async () => {
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))),
    );
    expect(await caught(fetchSlots(BASE, { timeoutMs: 10 }))).toMatchObject({ status: 0, code: "TIMEOUT" });
  });
});

describe("createBooking", () => {
  it("posts JSON with the Idempotency-Key header", async () => {
    fetchMock.mockResolvedValueOnce(json(201, { id: 12, slotId: 7, status: "confirmed" }));
    expect(await createBooking(BASE, input, "key-1")).toMatchObject({ id: 12 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`${BASE}/bookings`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Idempotency-Key")).toBe("key-1");
    expect(JSON.parse(init.body)).toEqual(input);
  });

  it("maps the API error format to VisitApiError", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { error: { code: "SLOT_TAKEN", message: "이미 예약된 시간입니다." } }));
    expect(await caught(createBooking(BASE, input, "k"))).toMatchObject({ status: 409, code: "SLOT_TAKEN" });
  });

  // Body copied from the live API (zod issues → [{ path, message }]).
  it("turns VALIDATION_FAILED details into field errors", async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, {
        error: {
          code: "VALIDATION_FAILED",
          message: "요청 값이 올바르지 않습니다.",
          details: [{ path: "phone", message: "전화번호 형식이 올바르지 않습니다." }],
        },
      }),
    );
    const e = await caught(createBooking(BASE, input, "k"));
    expect(describeError(e).fieldErrors).toEqual({ phone: "전화번호 형식이 올바르지 않습니다." });
  });

  it("reads Retry-After on 429", async () => {
    fetchMock.mockResolvedValueOnce(
      json(429, { error: { code: "TOO_MANY_REQUESTS", message: "…" } }, { "Retry-After": "42" }),
    );
    expect(await caught(createBooking(BASE, input, "k"))).toMatchObject({ code: "TOO_MANY_REQUESTS", retryAfter: 42 });
  });
});
