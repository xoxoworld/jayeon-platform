import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data?: unknown; error?: { code?: string; message: string } | null };

function fakeSupabase(results: Result[], canEdit = true) {
  const calls: string[] = [];
  const queue = [...results];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "update", "insert", "delete", "select", "eq", "order", "single", "maybeSingle"]) {
    chain[m] = (...args: unknown[]) => {
      calls.push(`${m}(${args.map((a) => JSON.stringify(a)).join(",")})`);
      return chain;
    };
  }
  chain.then = (resolve: (v: unknown) => void) =>
    resolve({ data: null, error: null, ...(queue.shift() ?? {}) });

  const storageCalls: string[] = [];
  const remove = vi.fn(async (paths: string[]) => {
    storageCalls.push(`remove:${paths.join(",")}`);
    return { data: null, error: null };
  });
  const download = vi.fn(async () => ({ data: new Blob([new Uint8Array([1, 2, 3])]), error: null }));
  const createSignedUploadUrl = vi.fn(async (p: string) => ({
    data: { path: p, token: "tok", signedUrl: "https://x" },
    error: null,
  }));
  const rpc = vi.fn(async (name: string, args: unknown) => {
    calls.push(`rpc(${name},${JSON.stringify(args)})`);
    return { data: canEdit, error: null };
  });
  const client = {
    rpc,
    ...chain,
    storage: {
      from: (bucket: string) => {
        storageCalls.push(`from:${bucket}`);
        return {
          remove,
          download,
          createSignedUploadUrl,
          getPublicUrl: (p: string) => ({ data: { publicUrl: `https://pub/${p}` } }),
          createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://signed/${p}` }, error: null }),
        };
      },
    },
  };
  return { client, calls, storageCalls, remove, download, createSignedUploadUrl };
}

const requireAdmin = vi.fn();
const updateTag = vi.fn();
const revalidatePath = vi.fn();
const removeWorkImageFiles = vi.fn(async () => {});
const storeWorkImage = vi.fn();
const processImage = vi.fn();
class ImageRejected extends Error {}
vi.mock("@/lib/auth/admin", () => ({ requireAdmin: () => requireAdmin() }));
vi.mock("next/cache", () => ({
  updateTag: (t: string) => updateTag(t),
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
}));
vi.mock("@/lib/supabase/imageStore", () => ({
  removeWorkImageFiles: (...a: unknown[]) => (removeWorkImageFiles as (...x: unknown[]) => unknown)(...a),
  storeWorkImage: (...a: unknown[]) => storeWorkImage(...a),
}));
vi.mock("@/lib/works/image", () => ({
  processImage: (...a: unknown[]) => processImage(...a),
  ImageRejected,
}));

const actions = await import("@/app/admin/(panel)/works/photoActions");

const PATH = "me/123e4567-e89b-42d3-a456-426614174000";

function as(role: "owner" | "staff" | "demo", results: Result[] = [], canEdit = true) {
  const fake = fakeSupabase(results, canEdit);
  requireAdmin.mockResolvedValue({ supabase: fake.client, profile: { id: "me", name: "나", role } });
  return fake;
}

const processed = {
  large: { data: Buffer.from("l"), width: 1280, height: 800 },
  thumb: { data: Buffer.from("t"), width: 640, height: 400 },
};

beforeEach(() => {
  requireAdmin.mockReset();
  updateTag.mockClear();
  revalidatePath.mockClear();
  removeWorkImageFiles.mockClear();
  storeWorkImage.mockReset();
  processImage.mockReset();
});

describe("requestUpload", () => {
  it("rejects heic without touching storage", async () => {
    const fake = as("owner");
    const r = await actions.requestUpload(1, { size: 1000, type: "image/heic" });
    expect(r).toEqual({ ok: false, message: "10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다." });
    expect(fake.storageCalls).toEqual([]);
    expect(fake.calls).toEqual([]);
  });

  it("returns a signed path under the user's folder", async () => {
    const fake = as("owner", [{ data: { id: 1, is_demo: false } }, { data: [{ id: 1 }] }]);
    const r = await actions.requestUpload(1, { size: 1000, type: "image/png" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.path.startsWith("me/")).toBe(true);
      expect(r.token).toBe("tok");
    }
    expect(fake.storageCalls).toEqual(["from:uploads"]);
  });

  it("demo on a seed work gets the edit message and no signed URL", async () => {
    const fake = as("demo", [], false);
    expect(await actions.requestUpload(1, { size: 1000, type: "image/png" })).toEqual({
      ok: false,
      message: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)",
    });
    expect(fake.storageCalls).toEqual([]);
  });

  it("refuses when the work already has 10 images", async () => {
    as("owner", [
      { data: { id: 1, is_demo: false } },
      { data: Array.from({ length: 10 }, (_, i) => ({ id: i })) },
    ]);
    expect(await actions.requestUpload(1, { size: 1000, type: "image/png" })).toEqual({
      ok: false,
      message: "실적당 사진은 10장까지입니다.",
    });
  });
});

describe("processUpload", () => {
  it.each(["someone-else/abc", "me/../x", "me2/x", "me/", `me/${"a".repeat(36)}/x`, "me/123e4567-e89b-42d3-a456-42661417400g"])(
    "rejects the path %s",
    async (p) => {
      const fake = as("owner");
      const r = await actions.processUpload(1, p);
      expect(r.ok).toBe(false);
      expect(fake.calls).toEqual([]);
      expect(fake.remove).not.toHaveBeenCalled();
    },
  );

  it("rejects a non-string path", async () => {
    const fake = as("owner");
    const r = await actions.processUpload(1, 5 as unknown as string);
    expect(r.ok).toBe(false);
    expect(fake.calls).toEqual([]);
  });

  it("demo on a seed work is refused before any storage work", async () => {
    const fake = as("demo", [], false);
    const r = await actions.processUpload(1, PATH);
    expect(r).toEqual({
      ok: false,
      message: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)",
    });
    expect(storeWorkImage).not.toHaveBeenCalled();
    expect(processImage).not.toHaveBeenCalled();
    expect(fake.download).not.toHaveBeenCalled();
    expect(fake.remove).toHaveBeenCalledWith([PATH]);
  });

  it("staff without edit rights gets the generic message", async () => {
    as("staff", [], false);
    expect(await actions.processUpload(1, PATH)).toEqual({ ok: false, message: "수정할 수 없는 실적입니다." });
    expect(storeWorkImage).not.toHaveBeenCalled();
  });

  it("deletes the original when the image is rejected", async () => {
    const fake = as("owner", [{ data: { id: 1, is_demo: false } }, { data: [] }]);
    processImage.mockRejectedValue(new ImageRejected("bad"));
    const r = await actions.processUpload(1, PATH);
    expect(r).toEqual({ ok: false, message: "이미지를 읽을 수 없습니다. 다른 파일을 올려 주세요." });
    expect(fake.remove).toHaveBeenCalledWith([PATH]);
    expect(storeWorkImage).not.toHaveBeenCalled();
  });

  it("stores demo images in portfolio-demo and skips updateTag", async () => {
    const fake = as("demo", [
      { data: { id: 5, is_demo: true } },
      { data: [{ sort_order: 0 }, { sort_order: 2 }] },
      { data: { id: 9, path: "works/5/u.webp", thumb_path: "works/5/u_s.webp", sort_order: 3 } },
    ]);
    processImage.mockResolvedValue(processed);
    storeWorkImage.mockResolvedValue({ path: "works/5/u.webp", thumbPath: "works/5/u_s.webp" });
    const r = await actions.processUpload(5, PATH);
    expect(storeWorkImage).toHaveBeenCalledWith("portfolio-demo", 5, processed);
    expect(updateTag).not.toHaveBeenCalled();
    expect(fake.remove).toHaveBeenCalledWith([PATH]);
    expect(fake.calls.some((c) => c.includes('"sort_order":3') && c.includes('"storage_bucket":"portfolio-demo"'))).toBe(true);
    expect(r.ok && r.image.url).toBe("https://signed/works/5/u.webp");
    expect(r.ok && r.image.bucket).toBe("portfolio-demo");
  });

  it("updates the public tag for a non-demo work", async () => {
    as("owner", [
      { data: { id: 1, is_demo: false } },
      { data: [] },
      { data: { id: 2, path: "works/1/u.webp", thumb_path: "works/1/u_s.webp", sort_order: 0 } },
    ]);
    processImage.mockResolvedValue(processed);
    storeWorkImage.mockResolvedValue({ path: "works/1/u.webp", thumbPath: "works/1/u_s.webp" });
    const r = await actions.processUpload(1, PATH);
    expect(updateTag).toHaveBeenCalledWith("works");
    expect(r.ok && r.image.url).toBe("https://pub/works/1/u.webp");
  });

  it("demo insert refused with room left in the work -> demo upload-cap message", async () => {
    const fake = as("demo", [
      { data: { id: 5, is_demo: true } },
      { data: Array.from({ length: 9 }, (_, i) => ({ sort_order: i })) },
      { error: { code: "42501", message: "rls" } },
      { data: Array.from({ length: 9 }, (_, i) => ({ id: i })) }, // recount
    ]);
    processImage.mockResolvedValue(processed);
    storeWorkImage.mockResolvedValue({ path: "works/5/u.webp", thumbPath: "works/5/u_s.webp" });
    const r = await actions.processUpload(5, PATH);
    expect(removeWorkImageFiles).toHaveBeenCalledWith("portfolio-demo", ["works/5/u.webp", "works/5/u_s.webp"]);
    expect(fake.remove).toHaveBeenCalledWith([PATH]);
    expect(updateTag).not.toHaveBeenCalled();
    expect(r).toEqual({
      ok: false,
      message: "데모 계정의 업로드 한도(30장)에 도달했습니다. 매일 03:00에 초기화됩니다.",
    });
  });

  it("insert refused after a concurrent upload filled the work (recount = 10) -> per-work message", async () => {
    as("demo", [
      { data: { id: 5, is_demo: true } },
      { data: Array.from({ length: 9 }, (_, i) => ({ sort_order: i })) },
      { error: { code: "42501", message: "rls" } },
      { data: Array.from({ length: 10 }, (_, i) => ({ id: i })) }, // recount
    ]);
    processImage.mockResolvedValue(processed);
    storeWorkImage.mockResolvedValue({ path: "works/5/u.webp", thumbPath: "works/5/u_s.webp" });
    expect(await actions.processUpload(5, PATH)).toEqual({ ok: false, message: "실적당 사진은 10장까지입니다." });
    expect(removeWorkImageFiles).toHaveBeenCalled();
  });

  it("non-demo owner refused at insert never sees the demo-cap message", async () => {
    as("owner", [
      { data: { id: 1, is_demo: false } },
      { data: Array.from({ length: 9 }, (_, i) => ({ sort_order: i })) },
      { error: { code: "42501", message: "rls" } },
      { data: Array.from({ length: 10 }, (_, i) => ({ id: i })) }, // recount
    ]);
    processImage.mockResolvedValue(processed);
    storeWorkImage.mockResolvedValue({ path: "works/1/u.webp", thumbPath: "works/1/u_s.webp" });
    expect(await actions.processUpload(1, PATH)).toEqual({ ok: false, message: "실적당 사진은 10장까지입니다." });
    expect(removeWorkImageFiles).toHaveBeenCalledWith("portfolio", ["works/1/u.webp", "works/1/u_s.webp"]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("42501 with a full work gives the per-work message", async () => {
    // A concurrent upload filled the work between our read and the insert is modelled
    // by the pre-check: 10 images is refused before any processing.
    const fake = as("owner", [
      { data: { id: 1, is_demo: false } },
      { data: Array.from({ length: 10 }, (_, i) => ({ sort_order: i })) },
    ]);
    const r = await actions.processUpload(1, PATH);
    expect(r).toEqual({ ok: false, message: "실적당 사진은 10장까지입니다." });
    expect(fake.remove).toHaveBeenCalledWith([PATH]);
    expect(processImage).not.toHaveBeenCalled();
  });
});

describe("deleteImage", () => {
  it("removes files only for rows actually deleted", async () => {
    as("staff", [{ data: [] }]);
    const r = await actions.deleteImage(3);
    expect(r.ok).toBe(false);
    expect(removeWorkImageFiles).not.toHaveBeenCalled();
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("removes files and updates the tag for a deleted portfolio image", async () => {
    as("owner", [
      { data: [{ path: "works/1/a.webp", thumb_path: "works/1/a_s.webp", storage_bucket: "portfolio", work_id: 1 }] },
    ]);
    expect(await actions.deleteImage(3)).toEqual({ ok: true });
    expect(removeWorkImageFiles).toHaveBeenCalledWith("portfolio", ["works/1/a.webp", "works/1/a_s.webp"]);
    expect(updateTag).toHaveBeenCalledWith("works");
  });

  it("does not update the tag for a demo image", async () => {
    as("demo", [
      { data: [{ path: "works/9/a.webp", thumb_path: "works/9/a_s.webp", storage_bucket: "portfolio-demo", work_id: 9 }] },
    ]);
    expect(await actions.deleteImage(3)).toEqual({ ok: true });
    expect(removeWorkImageFiles).toHaveBeenCalledWith("portfolio-demo", ["works/9/a.webp", "works/9/a_s.webp"]);
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("moveImage", () => {
  it("first renumbers sort_order starting at 0", async () => {
    const fake = as("owner", [
      { data: { work_id: 1, works: { is_demo: false } } },
      {
        data: [
          { id: 10, sort_order: 0 },
          { id: 11, sort_order: 1 },
          { id: 12, sort_order: 2 },
        ],
      },
      { data: [{ id: 12 }] },
      { data: [{ id: 10 }] },
      { data: [{ id: 11 }] },
    ]);
    expect(await actions.moveImage(12, "first")).toEqual({ ok: true });
    const updates = fake.calls.filter((c) => c.startsWith("update("));
    expect(updates).toEqual([
      'update({"sort_order":0})',
      'update({"sort_order":1})',
      'update({"sort_order":2})',
    ]);
    const eqs = fake.calls.filter((c) => c.startsWith("eq(\"id\""));
    expect(eqs).toEqual(['eq("id",12)', 'eq("id",12)', 'eq("id",10)', 'eq("id",11)']);
    expect(updateTag).toHaveBeenCalledWith("works");
  });

  it("shows the blocked message when an update changes 0 rows", async () => {
    as("demo", [
      { data: { work_id: 1, works: { is_demo: false } } },
      { data: [{ id: 10, sort_order: 0 }, { id: 11, sort_order: 1 }] },
      { data: [] },
    ]);
    expect(await actions.moveImage(11, "up")).toEqual({
      ok: false,
      message: "데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });
});
