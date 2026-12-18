import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ claimForwards: vi.fn(), saveForward: vi.fn() }));
const forwardInquiries = vi.fn();
vi.mock("@/lib/sitequote/forward", () => ({ forwardInquiries: (...a: unknown[]) => forwardInquiries(...a) }));

const { GET } = await import("@/app/api/cron/forward-inquiries/route");

const call = (query: string) => GET(new Request(`http://localhost/api/cron/forward-inquiries${query}`));

beforeEach(() => {
  forwardInquiries.mockReset();
  forwardInquiries.mockResolvedValue({ due: 2, sent: 1, retried: 1, failed: 0 });
  vi.stubEnv("FORWARD_CRON_SECRET", "cron-secret-value");
  vi.stubEnv("SITEQUOTE_API_URL", "https://sq.example");
  vi.stubEnv("SITEQUOTE_INTEGRATION_KEY", "sq_test");
});

describe("GET /api/cron/forward-inquiries", () => {
  it.each(["", "?key=", "?key=wrong", "?key=cron-secret-valuex", "?other=cron-secret-value"])(
    "404 with an empty body for %s; nothing claimed",
    async (query) => {
      const res = await call(query);
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("");
      expect(forwardInquiries).not.toHaveBeenCalled();
    },
  );

  it("404 when the secret is not configured, even for an empty key", async () => {
    vi.stubEnv("FORWARD_CRON_SECRET", "");
    expect((await call("?key=")).status).toBe(404);
    expect(forwardInquiries).not.toHaveBeenCalled();
  });

  it("the right key runs one batch of 5 and answers its counts with 200 and no-store", async () => {
    const res = await call("?key=cron-secret-value");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ due: 2, sent: 1, retried: 1, failed: 0 });
    expect(forwardInquiries.mock.calls[0]![1]).toEqual({
      limit: 5,
      config: { url: "https://sq.example", key: "sq_test" },
    });
  });
});
