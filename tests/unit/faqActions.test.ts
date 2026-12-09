import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data?: unknown; error?: { code?: string; message: string } | null };

function fakeSupabase(results: Result[]) {
  const calls: string[] = [];
  const queue = [...results];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "update", "insert", "delete", "select", "eq", "single", "rpc"]) {
    chain[m] = (...args: unknown[]) => {
      calls.push(`${m}(${args.map((a) => JSON.stringify(a)).join(",")})`);
      return chain;
    };
  }
  chain.then = (resolve: (v: unknown) => void) =>
    resolve({ data: null, error: null, ...(queue.shift() ?? {}) });
  return { client: chain, calls };
}

const requireAdmin = vi.fn();
const updateTag = vi.fn();
const revalidatePath = vi.fn();
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => updateTag(t),
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
}));

const actions = await import("@/app/admin/(panel)/faqs/actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const valid = { question: "견적은 무료인가요?", answer: "네, 무료입니다.", is_published: "on" };

function as(role: "owner" | "staff" | "demo", results: Result[] = []) {
  const fake = fakeSupabase(results);
  requireAdmin.mockResolvedValue({ supabase: fake.client, profile: { id: "me", name: "나", role } });
  return fake;
}

beforeEach(() => {
  requireAdmin.mockReset();
  updateTag.mockClear();
  revalidatePath.mockClear();
});

describe("faq actions", () => {
  it("owner create calls updateTag(faqs)", async () => {
    as("owner", [{ data: { id: 1, is_demo: false } }]);
    expect(await actions.createFaq(null, form(valid))).toEqual({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("faqs");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/faqs");
  });

  it("demo create does not call updateTag", async () => {
    as("demo", [{ data: { id: 2, is_demo: true } }]);
    expect(await actions.createFaq(null, form(valid))).toEqual({ ok: true });
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/admin/faqs");
  });

  it("demo limit error shows the limit message", async () => {
    as("demo", [{ error: { code: "42501", message: "limit" } }]);
    expect(await actions.createFaq(null, form(valid))).toEqual({
      ok: false,
      message: "데모 FAQ는 20개까지 둘 수 있습니다. 매일 03:00에 초기화됩니다.",
    });
  });

  it("staff delete with 0 rows shows the blocked message", async () => {
    as("staff", [{ data: [] }]);
    expect(await actions.deleteFaq(3, new FormData())).toEqual({
      ok: false,
      message: "삭제 권한이 없습니다 (DB 권한으로 차단됨)",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("move returning false shows the move message", async () => {
    const fake = as("owner", [{ data: false }]);
    expect(await actions.moveFaq(3, "up", new FormData())).toEqual({
      ok: false,
      message: "순서를 바꿀 수 없습니다.",
    });
    expect(fake.calls[0]).toBe('rpc("move_faq",{"p_id":3,"p_direction":"up"})');
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("invalid form returns field errors and does not touch the db", async () => {
    const fake = as("owner");
    const r = await actions.createFaq(null, form({ ...valid, question: "" }));
    expect(r?.ok).toBe(false);
    expect(r && !r.ok && r.message).toBe("입력값을 확인해 주세요.");
    expect(r && !r.ok && r.fields?.question).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });

  it("update with 0 rows reports a save failure", async () => {
    as("owner", [{ data: [] }]);
    expect(await actions.updateFaq(3, null, form(valid))).toEqual({ ok: false, message: "저장하지 못했습니다." });
  });
});

describe("faq actions (cache tag and role-specific messages)", () => {
  it("non-demo 42501 on create is a plain save failure", async () => {
    as("owner", [{ error: { code: "42501", message: "rls" } }]);
    expect(await actions.createFaq(null, form(valid))).toEqual({ ok: false, message: "저장하지 못했습니다." });
  });

  it("owner update and delete call updateTag(faqs)", async () => {
    as("owner", [{ data: [{ id: 3, is_demo: false }] }]);
    expect(await actions.updateFaq(3, null, form(valid))).toEqual({ ok: true });
    expect(updateTag).toHaveBeenCalledTimes(1);
    expect(updateTag).toHaveBeenCalledWith("faqs");
    updateTag.mockClear();
    as("owner", [{ data: [{ id: 3, is_demo: false }] }]);
    expect(await actions.deleteFaq(3, new FormData())).toEqual({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("faqs");
  });

  it("demo update and delete do not call updateTag", async () => {
    as("demo", [{ data: [{ id: 4, is_demo: true }] }]);
    expect(await actions.updateFaq(4, null, form(valid))).toEqual({ ok: true });
    as("demo", [{ data: [{ id: 4, is_demo: true }] }]);
    expect(await actions.deleteFaq(4, new FormData())).toEqual({ ok: true });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
