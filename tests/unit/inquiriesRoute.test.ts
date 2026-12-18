import { beforeEach, describe, expect, it, vi } from "vitest";

const submitInquiry = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  submitInquiry: (...a: unknown[]) => submitInquiry(...a),
  claimForwards: vi.fn(),
  saveForward: vi.fn(),
}));
// after() needs a request scope: capture its callbacks instead of running them.
const scheduled: (() => unknown)[] = [];
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => void scheduled.push(fn),
}));
const forwardInquiries = vi.fn();
vi.mock("@/lib/sitequote/forward", () => ({ forwardInquiries: (...a: unknown[]) => forwardInquiries(...a) }));

const { POST } = await import("@/app/api/inquiries/route");

const valid = {
  name: "홍길동",
  phone: "01012345678",
  category: "steel",
  area: "",
  detail: "창고 신축 견적 부탁드립니다.",
  agree: true,
  botcheck: false,
};

const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost/api/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7", ...headers },
      body,
    }),
  );

beforeEach(() => {
  submitInquiry.mockReset();
  forwardInquiries.mockReset();
  scheduled.length = 0;
  vi.stubEnv("RATE_LIMIT_SALT", "test-salt");
  vi.stubEnv("RATE_LIMIT_WINDOW_MINUTES", "");
});

describe("POST /api/inquiries", () => {
  it("rejects a non-JSON body with 400 without touching the DB", async () => {
    const res = await post("name=x");
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("bad_request");
    expect(submitInquiry).not.toHaveBeenCalled();
  });

  it("rejects a body over 10 KB with 400", async () => {
    const res = await post(JSON.stringify({ ...valid, detail: "가".repeat(6000) }));
    expect(res.status).toBe(400);
    expect(submitInquiry).not.toHaveBeenCalled();
  });

  it("answers 201 to a honeypot hit without saving", async () => {
    const res = await post(JSON.stringify({ ...valid, botcheck: true }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(submitInquiry).not.toHaveBeenCalled();
  });

  it("returns 422 with field messages for invalid input", async () => {
    const res = await post(JSON.stringify({ ...valid, phone: "12" }));
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.fields.phone).toBeTruthy();
  });

  it("maps rate_limited to 429 with Retry-After", async () => {
    submitInquiry.mockResolvedValue({ ok: false, reason: "rate_limited" });
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("600");
    expect((await res.json()).error.code).toBe("rate_limited");
  });

  it("maps a DB error to 500 with a generic message", async () => {
    submitInquiry.mockResolvedValue({ ok: false, reason: "error" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(500);
    expect((await res.json()).error.message).toBe("잠시 후 다시 시도해 주세요.");
  });

  it("saves a valid inquiry with normalized phone and a hashed ip", async () => {
    submitInquiry.mockResolvedValue({ ok: true, id: "x" });
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(201);
    const [input, ipHash] = submitInquiry.mock.calls[0];
    expect(input.phone).toBe("010-1234-5678");
    expect(input.area).toBeNull();
    expect(ipHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns 500 when the salt is missing", async () => {
    vi.stubEnv("RATE_LIMIT_SALT", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(500);
    expect(submitInquiry).not.toHaveBeenCalled();
  });

  it("answers 201 before delivery runs, and schedules one delivery for that inquiry", async () => {
    submitInquiry.mockResolvedValue({ ok: true, id: "i1" });
    forwardInquiries.mockResolvedValue({ due: 1, sent: 1, retried: 0, failed: 0 });
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(forwardInquiries).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    await scheduled[0]!();
    expect(forwardInquiries).toHaveBeenCalledTimes(1);
    expect(forwardInquiries.mock.calls[0]![1]).toMatchObject({ id: "i1", limit: 1 });
  });

  it("the honeypot and failed saves schedule nothing", async () => {
    await post(JSON.stringify({ ...valid, botcheck: true }));
    submitInquiry.mockResolvedValue({ ok: false, reason: "rate_limited" });
    await post(JSON.stringify(valid));
    expect(scheduled).toHaveLength(0);
  });

  it("a delivery that never settles does not hold the response", async () => {
    submitInquiry.mockResolvedValue({ ok: true, id: "i1" });
    forwardInquiries.mockReturnValue(new Promise(() => {}));
    const res = await post(JSON.stringify(valid));
    expect(res.status).toBe(201);
    void scheduled[0]!();
  });
});
