import { afterEach, describe, expect, it, vi } from "vitest";
import type { ForwardInquiry } from "@/lib/sitequote/client";
import { forwardInquiries, type ForwardDeps } from "@/lib/sitequote/forward";
import type { SendResult } from "@/lib/sitequote/outcome";

const config = { url: "https://sq.example", key: "sq_test" };
const now = new Date("2026-12-18T00:00:00Z");
const row = (id: string): ForwardInquiry => ({
  id,
  name: "홍길동",
  phone: "010-1234-5678",
  category: null,
  area: null,
  detail: "창고 신축 견적 부탁드립니다.",
  forward_attempts: 0,
});

function deps(rows: ForwardInquiry[], results: Record<string, SendResult>): ForwardDeps & {
  claim: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  send: ReturnType<typeof vi.fn>;
} {
  return {
    claim: vi.fn(async () => rows),
    save: vi.fn(async () => {}),
    send: vi.fn(async (r: ForwardInquiry) => results[r.id]!),
    now: () => now,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("forwardInquiries", () => {
  it("with no config nothing is claimed or sent", async () => {
    const d = deps([row("a")], {});
    expect(await forwardInquiries(d, { limit: 5, config: null })).toEqual({ due: 0, sent: 0, retried: 0, failed: 0 });
    expect(d.claim).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
  });

  it("sends each claimed row and saves its next state, counting sent/retried/failed", async () => {
    const d = deps([row("a"), row("b"), row("c")], {
      a: { kind: "http", status: 201, retryAfterSec: null },
      b: { kind: "http", status: 503, retryAfterSec: null },
      c: { kind: "http", status: 422, retryAfterSec: null },
    });
    expect(await forwardInquiries(d, { limit: 5, config })).toEqual({ due: 3, sent: 1, retried: 1, failed: 1 });
    const saved = Object.fromEntries(d.save.mock.calls.map(([id, u]) => [id, u.forward_status]));
    expect(saved).toEqual({ a: "sent", b: "pending", c: "failed" });
    expect(d.send).toHaveBeenCalledWith(row("a"), config);
  });

  it("passes the id and limit to claim", async () => {
    const d = deps([], {});
    await forwardInquiries(d, { id: "x", limit: 1, config });
    expect(d.claim).toHaveBeenCalledWith({ id: "x", limit: 1 });
  });

  it("a claim or save that throws is logged and the summary still returns", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps([row("a"), row("b")], {
      a: { kind: "http", status: 201, retryAfterSec: null },
      b: { kind: "http", status: 201, retryAfterSec: null },
    });
    d.save.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    const summary = await forwardInquiries(d, { limit: 5, config });
    expect(summary.due).toBe(2);
    expect(summary.sent).toBe(1);
    d.claim.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await forwardInquiries(d, { limit: 5, config })).toEqual({ due: 0, sent: 0, retried: 0, failed: 0 });
    expect(console.error).toHaveBeenCalled();
  });

  it("a send that throws is stored as a network failure and retried", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps([row("a")], {});
    d.send.mockImplementationOnce(async () => {
      throw new Error("boom");
    });
    expect(await forwardInquiries(d, { limit: 5, config })).toEqual({ due: 1, sent: 0, retried: 1, failed: 0 });
    expect(d.save).toHaveBeenCalledWith("a", expect.objectContaining({ forward_status: "pending", forward_error: "network" }));
  });
});

describe("claimDue and deliverClaimed", () => {
  it("claimDue returns nothing without config and swallows claim errors", async () => {
    const { claimDue } = await import("@/lib/sitequote/forward");
    const d = deps([row("a")], {});
    expect(await claimDue(d, { limit: 5, config: null })).toEqual([]);
    expect(d.claim).not.toHaveBeenCalled();
    vi.spyOn(console, "error").mockImplementation(() => {});
    d.claim.mockImplementationOnce(async () => {
      throw new Error("db down");
    });
    expect(await claimDue(d, { limit: 5, config })).toEqual([]);
  });

  it("deliverClaimed sends the given rows and counts them", async () => {
    const { deliverClaimed } = await import("@/lib/sitequote/forward");
    const d = deps([], { a: { kind: "http", status: 201, retryAfterSec: null } });
    expect(await deliverClaimed(d, [row("a")], config)).toEqual({ due: 1, sent: 1, retried: 0, failed: 0 });
    expect(d.claim).not.toHaveBeenCalled();
  });
});
