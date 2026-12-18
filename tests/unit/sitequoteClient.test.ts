import { afterEach, describe, expect, it, vi } from "vitest";
import { sendToSitequote, sitequoteConfig, type ForwardInquiry } from "@/lib/sitequote/client";

const inquiry: ForwardInquiry = {
  id: "i1",
  name: "홍길동",
  phone: "010-1234-5678",
  category: "steel",
  area: "서울 강남구",
  detail: "창고 신축 견적 부탁드립니다.",
  forward_attempts: 0,
};
const config = { url: "https://sq.example", key: "sq_test" };

function fakeFetch(res: Response | unknown) {
  return vi.fn<typeof fetch>(async () => {
    if (!(res instanceof Response)) throw res;
    return res;
  });
}

afterEach(() => vi.restoreAllMocks());

describe("sendToSitequote", () => {
  it("sends the mapped body with key, idempotency key and request id", async () => {
    const fetch = fakeFetch(new Response("{}", { status: 201 }));
    expect(await sendToSitequote(inquiry, config, { fetch })).toEqual({ kind: "http", status: 201, retryAfterSec: null });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://sq.example/v1/integrations/inquiries");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "홍길동",
      phone: "010-1234-5678",
      category: "철골 · 판넬 공사",
      region: "서울 강남구",
      description: "창고 신축 견적 부탁드립니다.",
    });
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe("Bearer sq_test");
    expect(headers.get("idempotency-key")).toBe("i1");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("x-request-id")).toMatch(/^jy-[0-9a-f-]{36}$/);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.redirect).toBe("manual");
  });

  it("logs a 2xx other than 200/201 as a failure, matching how it is stored", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    const fetch = fakeFetch(new Response(null, { status: 204 }));
    expect(await sendToSitequote(inquiry, config, { fetch })).toEqual({ kind: "http", status: 204, retryAfterSec: null });
    expect(warn).toHaveBeenCalled();
  });

  it("omits category and region when they are null", async () => {
    const fetch = fakeFetch(new Response("{}", { status: 200 }));
    await sendToSitequote({ ...inquiry, category: null, area: null }, config, { fetch });
    const body = JSON.parse(String(fetch.mock.calls[0]![1]?.body));
    expect(body).not.toHaveProperty("category");
    expect(body).not.toHaveProperty("region");
  });

  it("reports status and Retry-After", async () => {
    const fetch = fakeFetch(new Response("{}", { status: 429, headers: { "Retry-After": "120" } }));
    expect(await sendToSitequote(inquiry, config, { fetch })).toEqual({ kind: "http", status: 429, retryAfterSec: 120 });
    const bad = fakeFetch(new Response("{}", { status: 429, headers: { "Retry-After": "soon" } }));
    expect(await sendToSitequote(inquiry, config, { fetch: bad })).toEqual({ kind: "http", status: 429, retryAfterSec: null });
  });

  it("reports a timeout and a network error without throwing", async () => {
    const timeout = fakeFetch(new DOMException("t", "TimeoutError"));
    expect(await sendToSitequote(inquiry, config, { fetch: timeout })).toEqual({ kind: "timeout" });
    const network = fakeFetch(new TypeError("fetch failed"));
    expect(await sendToSitequote(inquiry, config, { fetch: network })).toEqual({ kind: "network" });
  });

  it("never logs the name, phone, detail or key", async () => {
    const lines: string[] = [];
    for (const level of ["log", "warn", "error"] as const)
      vi.spyOn(console, level).mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
    await sendToSitequote(inquiry, config, { fetch: fakeFetch(new Response("{}", { status: 503 })) });
    await sendToSitequote(inquiry, config, { fetch: fakeFetch(new Response("{}", { status: 201 })) });
    const out = lines.join("\n");
    expect(out).toContain("i1");
    for (const secret of ["홍길동", "010-1234-5678", "창고 신축", "sq_test"]) expect(out).not.toContain(secret);
  });
});

describe("sitequoteConfig", () => {
  it("is null unless both values are set, and trims a trailing slash", () => {
    expect(sitequoteConfig({})).toBeNull();
    expect(sitequoteConfig({ SITEQUOTE_API_URL: "https://sq.example" })).toBeNull();
    expect(sitequoteConfig({ SITEQUOTE_INTEGRATION_KEY: "sq_x" })).toBeNull();
    expect(sitequoteConfig({ SITEQUOTE_API_URL: "https://sq.example/", SITEQUOTE_INTEGRATION_KEY: "sq_x" })).toEqual({
      url: "https://sq.example",
      key: "sq_x",
    });
  });
});
