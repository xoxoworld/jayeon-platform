import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ claimForwards: vi.fn(), saveForward: vi.fn() }));
// after() needs a request scope: capture its callbacks instead of running them.
const scheduled: (() => unknown)[] = [];
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => void scheduled.push(fn),
}));
const claimDue = vi.fn();
const deliverClaimed = vi.fn();
vi.mock("@/lib/sitequote/forward", () => ({
  claimDue: (...a: unknown[]) => claimDue(...a),
  deliverClaimed: (...a: unknown[]) => deliverClaimed(...a),
}));

const { GET } = await import("@/app/api/cron/forward-inquiries/route");

const call = (query: string) => GET(new Request(`http://localhost/api/cron/forward-inquiries${query}`));
const config = { url: "https://sq.example", key: "sq_test" };
const rows = [{ id: "a" }, { id: "b" }];

beforeEach(() => {
  scheduled.length = 0;
  claimDue.mockReset();
  deliverClaimed.mockReset();
  claimDue.mockResolvedValue(rows);
  deliverClaimed.mockResolvedValue({ due: 2, sent: 2, retried: 0, failed: 0 });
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
      expect(claimDue).not.toHaveBeenCalled();
    },
  );

  it("404 when the secret is not configured, even for an empty key", async () => {
    vi.stubEnv("FORWARD_CRON_SECRET", "");
    expect((await call("?key=")).status).toBe(404);
    expect(claimDue).not.toHaveBeenCalled();
  });

  it("the right key claims one batch of 5, answers how many are due at once, and sends after the response", async () => {
    const res = await call("?key=cron-secret-value");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ due: 2 });
    expect(claimDue.mock.calls[0]![1]).toEqual({ limit: 5, config });
    expect(deliverClaimed).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    await scheduled[0]!();
    expect(deliverClaimed.mock.calls[0]!.slice(1)).toEqual([rows, config]);
  });

  it("a send that never settles does not hold the answer (UptimeRobot must not time out)", async () => {
    deliverClaimed.mockReturnValue(new Promise(() => {}));
    const res = await call("?key=cron-secret-value");
    expect(res.status).toBe(200);
    void scheduled[0]?.();
  });

  it("with nothing due it schedules nothing", async () => {
    claimDue.mockResolvedValue([]);
    expect(await (await call("?key=cron-secret-value")).json()).toEqual({ due: 0 });
    expect(scheduled).toHaveLength(0);
  });
});
