import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data?: unknown; error?: { code?: string; message: string } | null };

// Thenable query-builder stand-in. Each awaited chain consumes the next queued result.
function fakeSupabase(results: Result[]) {
  const calls: string[] = [];
  const queue = [...results];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "update", "insert", "delete", "select", "eq", "single", "maybeSingle"]) {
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
const removeWorkImageFiles = vi.fn(async () => {});
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("next/cache", () => ({ updateTag: (t: string) => updateTag(t), revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  }),
}));
vi.mock("@/lib/supabase/imageStore", () => ({
  removeWorkImageFiles: (...a: unknown[]) => (removeWorkImageFiles as (...x: unknown[]) => unknown)(...a),
}));

const actions = await import("@/app/admin/(panel)/works/actions");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const valid = { title: "한옥 신축", category_slug: "house", sort_order: "1" };

function as(role: "owner" | "staff" | "demo", results: Result[] = []) {
  const fake = fakeSupabase(results);
  requireAdmin.mockResolvedValue({ supabase: fake.client, profile: { id: "me", name: "나", role } });
  return fake;
}

beforeEach(() => {
  requireAdmin.mockReset();
  updateTag.mockClear();
  revalidatePath.mockClear();
  removeWorkImageFiles.mockClear();
});

describe("createWork", () => {
  it("validates input before touching the DB", async () => {
    const fake = as("owner");
    const r = await actions.createWork(null, form({ ...valid, category_slug: "" }));
    expect(r?.ok).toBe(false);
    expect(r && !r.ok && r.fields?.category_slug).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });

  it("owner calls updateTag(works) and redirects to the edit page", async () => {
    as("owner", [{ data: { id: 7, is_demo: false } }]);
    await expect(actions.createWork(null, form(valid))).rejects.toThrow("NEXT_REDIRECT:/admin/works/7");
    expect(updateTag).toHaveBeenCalledWith("works");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/works", "layout");
  });

  it("demo does not call updateTag", async () => {
    as("demo", [{ data: { id: 8, is_demo: true } }]);
    await expect(actions.createWork(null, form(valid))).rejects.toThrow("NEXT_REDIRECT:/admin/works/8");
    expect(updateTag).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/admin/works", "layout");
  });

  it("maps an unknown region (23503) to a region_code field error", async () => {
    as("owner", [{ error: { code: "23503", message: "fk" } }]);
    const r = await actions.createWork(null, form({ ...valid, region_code: "99999" }));
    expect(r).toMatchObject({ ok: false, fields: { region_code: "지역을 다시 선택해 주세요." } });
  });

  it("maps a check violation (23514) to the generic message", async () => {
    as("owner", [{ error: { code: "23514", message: "check" } }]);
    expect(await actions.createWork(null, form(valid))).toEqual({ ok: false, message: "입력값을 확인해 주세요." });
  });

  it("demo over quota shows the 5-work message", async () => {
    as("demo", [{ error: { code: "42501", message: "rls" } }]);
    expect(await actions.createWork(null, form(valid))).toEqual({
      ok: false,
      message: "데모 실적은 5개까지 만들 수 있습니다. 매일 03:00에 초기화됩니다.",
    });
  });
});

describe("updateWork", () => {
  it("demo on a seed work shows the DB-blocked message", async () => {
    as("demo", [{ data: [] }]);
    expect(await actions.updateWork(1, null, form(valid))).toEqual({
      ok: false,
      message: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("maps 23503 on update too", async () => {
    as("owner", [{ error: { code: "23503", message: "fk" } }]);
    const r = await actions.updateWork(1, null, form({ ...valid, region_code: "99999" }));
    expect(r).toMatchObject({ ok: false, fields: { region_code: "지역을 다시 선택해 주세요." } });
  });

  it("returns ok and updates the tag for an owner", async () => {
    as("owner", [{ data: [{ id: 1, is_demo: false }] }]);
    expect(await actions.updateWork(1, null, form(valid))).toEqual({ ok: true });
    expect(updateTag).toHaveBeenCalledWith("works");
  });
});

describe("deleteWork", () => {
  it("staff is blocked with a message and removes no files", async () => {
    as("staff", [
      { data: { is_demo: false, work_images: [{ path: "a", thumb_path: "a_s", storage_bucket: "portfolio" }] } },
      { data: [] },
    ]);
    expect(await actions.deleteWork(1, form({}))).toEqual({
      ok: false,
      message: "삭제 권한이 없습니다 (DB 권한으로 차단됨)",
    });
    expect(removeWorkImageFiles).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("owner removes files per bucket, then updateTag and redirect", async () => {
    as("owner", [
      {
        data: {
          is_demo: false,
          work_images: [
            { path: "works/1/a.webp", thumb_path: "works/1/a_s.webp", storage_bucket: "portfolio" },
            { path: "works/1/b.webp", thumb_path: "works/1/b_s.webp", storage_bucket: "portfolio" },
          ],
        },
      },
      { data: [{ id: 1 }] },
    ]);
    await expect(actions.deleteWork(1, form({}))).rejects.toThrow("NEXT_REDIRECT:/admin/works");
    expect(removeWorkImageFiles).toHaveBeenCalledTimes(1);
    expect(removeWorkImageFiles).toHaveBeenCalledWith("portfolio", [
      "works/1/a.webp",
      "works/1/a_s.webp",
      "works/1/b.webp",
      "works/1/b_s.webp",
    ]);
    expect(updateTag).toHaveBeenCalledWith("works");
  });
});
