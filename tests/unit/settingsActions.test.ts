import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const requireAdmin = vi.fn();
const updateTag = vi.fn();
const revalidatePath = vi.fn();
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => updateTag(t),
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
}));

const actions = await import("@/app/admin/(panel)/settings/actions");

const form = (over: Record<string, string> = {}) => {
  const fd = new FormData();
  const base: Record<string, string> = {};
  for (const k of ["career", "projects", "fields", "rehire"]) {
    base[`${k}.label`] = `${k} 라벨`;
    base[`${k}.value`] = "10";
    base[`${k}.suffix`] = "년";
  }
  for (const [k, v] of Object.entries({ ...base, ...over })) fd.set(k, v);
  return fd;
};

function as(role: "owner" | "staff" | "demo", result: unknown = { error: null }) {
  rpc.mockResolvedValue(result);
  requireAdmin.mockResolvedValue({ supabase: { rpc }, profile: { id: "me", name: "나", role } });
}

beforeEach(() => {
  rpc.mockReset();
  requireAdmin.mockReset();
  updateTag.mockClear();
  revalidatePath.mockClear();
});

describe("saveSiteStats", () => {
  it("owner save calls save_site_stats with 4 items and updateTag(site-stats)", async () => {
    as("owner");
    expect(await actions.saveSiteStats(null, form())).toEqual({ ok: true, message: "저장했습니다." });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe("save_site_stats");
    expect(args.p_stats).toHaveLength(4);
    expect(args.p_stats[0]).toEqual({ key: "career", label: "career 라벨", value: 10, suffix: "년" });
    expect(updateTag).toHaveBeenCalledWith("site-stats");
    expect(revalidatePath).toHaveBeenCalledWith("/admin/settings");
  });

  it("demo save does not call updateTag", async () => {
    as("demo");
    expect((await actions.saveSiteStats(null, form()))?.ok).toBe(true);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("rpc error returns 저장하지 못했습니다.", async () => {
    as("owner", { error: { code: "42501", message: "no" } });
    expect(await actions.saveSiteStats(null, form())).toEqual({ ok: false, message: "저장하지 못했습니다." });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("invalid form does not call the rpc", async () => {
    as("owner");
    const r = await actions.saveSiteStats(null, form({ "career.value": "-1" }));
    expect(r?.ok).toBe(false);
    expect(r && !r.ok && r.message).toBe("입력값을 확인해 주세요.");
    expect(r && !r.ok && r.fields?.["career.value"]).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});
