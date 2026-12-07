import { beforeEach, describe, expect, it, vi } from "vitest";

// A thenable query-builder stand-in: every method returns the chain, awaiting it yields `result`.
function fakeSupabase(result: { data?: unknown; error?: { code?: string; message: string } | null }) {
  const calls: string[] = [];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "update", "insert", "delete", "select", "eq", "single", "maybeSingle", "order"]) {
    chain[m] = (...args: unknown[]) => {
      calls.push(`${m}(${args.map((a) => JSON.stringify(a)).join(",")})`);
      return chain;
    };
  }
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...result });
  return { client: chain, calls };
}

const requireAdmin = vi.fn();
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

const actions = await import("@/app/admin/(panel)/inquiries/[id]/actions");
const { getInquiry } = await import("@/lib/admin/inquiries");

const ID = "7f9c2b1e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
function as(role: "owner" | "staff" | "demo", result: Parameters<typeof fakeSupabase>[0] = {}) {
  const fake = fakeSupabase(result);
  requireAdmin.mockResolvedValue({ supabase: fake.client, profile: { id: "me", name: "나", role } });
  return fake;
}

beforeEach(() => requireAdmin.mockReset());

describe("changeStatus", () => {
  it("rejects an unknown status without calling update", async () => {
    const fake = as("owner");
    const r = await actions.changeStatus(ID, form({ status: "deleted" }));
    expect(r.ok).toBe(false);
    expect(fake.calls.some((c) => c.startsWith("update"))).toBe(false);
  });

  it("updates only the status column", async () => {
    const fake = as("demo", { data: [{ id: ID }] });
    expect(await actions.changeStatus(ID, form({ status: "consulting" }))).toEqual({ ok: true });
    expect(fake.calls).toContain('update({"status":"consulting"})');
  });
});

describe("changeStatus quota", () => {
  it("maps an RLS rejection for demo to the quota message", async () => {
    as("demo", { error: { code: "42501", message: "new row violates row-level security policy" } });
    expect(await actions.changeStatus(ID, form({ status: "closed" }))).toEqual({
      ok: false,
      message: "데모 변경 한도에 도달했습니다. 매일 03:00에 초기화됩니다.",
    });
  });
});

describe("addNote", () => {
  it("limits demo notes to 300 chars before touching the DB", async () => {
    const fake = as("demo");
    const r = await actions.addNote(ID, form({ body: "가".repeat(301) }));
    expect(r).toEqual({ ok: false, message: "데모 계정 메모는 300자까지입니다." });
    expect(fake.calls.some((c) => c.startsWith("insert"))).toBe(false);
  });

  it("maps an RLS rejection for demo to the quota message", async () => {
    as("demo", { error: { code: "42501", message: "new row violates row-level security policy" } });
    const r = await actions.addNote(ID, form({ body: "메모" }));
    expect(r).toEqual({ ok: false, message: "데모 메모 한도에 도달했습니다. 매일 03:00에 초기화됩니다." });
  });

  it("rejects an empty note", async () => {
    as("staff");
    expect((await actions.addNote(ID, form({ body: "   " }))).ok).toBe(false);
  });
});

describe("deleteInquiry", () => {
  it("explains a DB-blocked delete to the demo account", async () => {
    as("demo", { data: [] });
    expect(await actions.deleteInquiry(ID, form({}))).toEqual({
      ok: false,
      message: "데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)",
    });
  });

  it("explains a DB-blocked delete to staff", async () => {
    as("staff", { data: [] });
    expect(await actions.deleteInquiry(ID, form({}))).toEqual({
      ok: false,
      message: "삭제 권한이 없습니다 (DB 권한으로 차단됨)",
    });
  });

  it("redirects to the list after the owner deletes", async () => {
    as("owner", { data: [{ id: ID }] });
    await expect(actions.deleteInquiry(ID, form({}))).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("getInquiry", () => {
  it("returns null for a non-uuid id without querying", async () => {
    const fake = fakeSupabase({});
    expect(await getInquiry(fake.client as never, "not-a-uuid")).toBeNull();
    expect(fake.calls).toEqual([]);
  });
});
