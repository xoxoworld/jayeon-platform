import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
const TAG = `${FIXTURE_PREFIX}works-${Date.now().toString(36)}`;

type U = { id: string; client: SupabaseClient };
let owner: U, staff: U, demo: U, nobody: U;
let seedWorkId: number;

const workBase = { category_slug: "steel", location: "서울", is_published: true };

async function insertWork(client: SupabaseClient, suffix: string, extra: Record<string, unknown> = {}) {
  return client
    .from("works")
    .insert({ ...workBase, title: `${TAG}-${suffix}`, ...extra })
    .select("id, is_demo, created_by")
    .single();
}

async function mustInsertWork(client: SupabaseClient, suffix: string) {
  const r = await insertWork(client, suffix);
  if (r.error) throw r.error;
  return r.data;
}

function image(workId: number, n: number, bucket?: string) {
  const id = crypto.randomUUID();
  return {
    work_id: workId,
    path: `works/${workId}/${id}.webp`,
    thumb_path: `works/${workId}/${id}_s.webp`,
    width: 100,
    height: 100,
    sort_order: n,
    ...(bucket ? { storage_bucket: bucket } : {}),
  };
}

async function cleanDemoWorks() {
  await admin.from("works").delete().eq("is_demo", true).like("title", `${TAG}%`);
  await admin.from("demo_uploads").delete().gte("id", 0);
}

beforeAll(async () => {
  [owner, staff, demo, nobody] = await Promise.all([
    createTestUser("owner", "rlsworks"),
    createTestUser("staff", "rlsworks"),
    createTestUser("demo", "rlsworks"),
    createTestUser(null, "rlsworks"),
  ]);
  const seed = await admin
    .from("works")
    .insert({ ...workBase, title: `${TAG}-seed`, is_seed: true })
    .select("id")
    .single();
  if (seed.error) throw seed.error;
  seedWorkId = seed.data.id;
});

afterAll(async () => {
  await admin.from("demo_uploads").delete().gte("id", 0);
  await admin.from("works").delete().like("title", `${FIXTURE_PREFIX}%`);
  for (const u of [owner, staff, demo, nobody]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("demo isolation", () => {
  it("anon does not see demo works even when published", async () => {
    const w = await mustInsertWork(demo.client, "anon");
    const { data } = await anon.from("works").select("id").eq("id", w.id);
    expect(data ?? []).toEqual([]);
    await cleanDemoWorks();
  });

  it("client-sent is_demo is ignored", async () => {
    const bad = await insertWork(demo.client, "isdemo", { is_demo: false });
    expect(bad.error).not.toBeNull();
    const ok = await insertWork(demo.client, "isdemo2");
    expect(ok.error).toBeNull();
    expect(ok.data!.is_demo).toBe(true);
    expect(ok.data!.created_by).toBe(demo.id);
    await cleanDemoWorks();
  });

  it("owner work is_demo is false", async () => {
    const w = await mustInsertWork(owner.client, "owner");
    expect(w.is_demo).toBe(false);
    expect(w.created_by).toBe(owner.id);
  });

  it("demo cannot update or delete a seed work", async () => {
    const upd = await demo.client.from("works").update({ title: `${TAG}-hacked` }).eq("id", seedWorkId).select("id");
    expect(upd.data ?? []).toEqual([]);
    const del = await demo.client.from("works").delete().eq("id", seedWorkId).select("id");
    expect(del.data ?? []).toEqual([]);
  });

  it("demo can update and delete its own work", async () => {
    const w = await mustInsertWork(demo.client, "own");
    const upd = await demo.client.from("works").update({ location: "부산" }).eq("id", w.id).select("id");
    expect(upd.data).toHaveLength(1);
    const del = await demo.client.from("works").delete().eq("id", w.id).select("id");
    expect(del.data).toHaveLength(1);
  });

  it("demo image must use portfolio-demo bucket", async () => {
    const w = await mustInsertWork(demo.client, "bucket");
    const bad = await demo.client.from("work_images").insert(image(w.id, 1, "portfolio"));
    expect(bad.error?.code).toBe("42501");
    const ok = await demo.client.from("work_images").insert(image(w.id, 1, "portfolio-demo"));
    expect(ok.error).toBeNull();
    await cleanDemoWorks();
  });
});

describe("staff and nobody", () => {
  it("staff cannot delete a work, owner can", async () => {
    const w = await mustInsertWork(owner.client, "staffdel");
    const s = await staff.client.from("works").delete().eq("id", w.id).select("id");
    expect(s.data ?? []).toEqual([]);
    const o = await owner.client.from("works").delete().eq("id", w.id).select("id");
    expect(o.data).toHaveLength(1);
  });

  it("nobody (no profile) cannot insert works", async () => {
    const r = await insertWork(nobody.client, "nobody");
    expect(r.error).not.toBeNull();
  });
});

describe("quotas", () => {
  it("demo is limited to 5 works", async () => {
    await cleanDemoWorks();
    const existing = await admin.from("works").select("id", { count: "exact", head: true }).eq("is_demo", true);
    const room = 5 - (existing.count ?? 0);
    for (let i = 0; i < room; i++) await mustInsertWork(demo.client, `q${i}`);
    const over = await insertWork(demo.client, "q-over");
    expect(over.error?.code).toBe("42501");
    await cleanDemoWorks();
  });

  it("images per work are limited to 10", async () => {
    const w = await mustInsertWork(owner.client, "img10");
    for (let n = 1; n <= 10; n++) {
      const r = await owner.client.from("work_images").insert(image(w.id, n));
      expect(r.error).toBeNull();
    }
    const over = await owner.client.from("work_images").insert(image(w.id, 11));
    expect(over.error?.code).toBe("42501");
  });

  it("demo uploads are limited to 30 between resets", async () => {
    await cleanDemoWorks();
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) ids.push((await mustInsertWork(demo.client, `up${i}`)).id);
    let n = 0;
    for (const id of ids) {
      for (let k = 1; k <= 6; k++) {
        const r = await demo.client.from("work_images").insert(image(id, k, "portfolio-demo"));
        expect(r.error).toBeNull();
        n++;
      }
    }
    expect(n).toBe(30);
    const over = await demo.client.from("work_images").insert(image(ids[0], 7, "portfolio-demo"));
    expect(over.error?.code).toBe("42501");
    await cleanDemoWorks();
  });
});

describe("image paths", () => {
  it("image path must live under its own work", async () => {
    const w = await mustInsertWork(owner.client, "path");
    const r = await owner.client.from("work_images").insert({ ...image(w.id, 1), path: "works/999999/x.webp" });
    expect(r.error?.code).toBe("42501");
    const t = await owner.client.from("work_images").insert({ ...image(w.id, 1), thumb_path: "works/999999/x.webp" });
    expect(t.error?.code).toBe("42501");
  });

  it("rejects traversal and non-uuid names", async () => {
    const w = await mustInsertWork(owner.client, "trav");
    const u = crypto.randomUUID();
    const trav = await owner.client
      .from("work_images")
      .insert({ ...image(w.id, 1), path: `works/${w.id}/../999999/${u}.webp` });
    expect(trav.error?.code).toBe("42501");
    const trav2 = await owner.client.from("work_images").insert({ ...image(w.id, 1), path: `works/${w.id}/../other/x.webp` });
    expect(trav2.error?.code).toBe("42501");
    const bad = await owner.client.from("work_images").insert({ ...image(w.id, 1), thumb_path: `works/${w.id}/x_s.webp` });
    expect(bad.error?.code).toBe("42501");
  });
});

describe("bulk inserts in one statement", () => {
  it("demo bulk insert of 6 works is rejected and persists nothing", async () => {
    await cleanDemoWorks();
    const rows = Array.from({ length: 6 }, (_, i) => ({ ...workBase, title: `${TAG}-bulk${i}` }));
    const r = await demo.client.from("works").insert(rows);
    expect(r.error?.code).toBe("42501");
    const left = await admin.from("works").select("id", { count: "exact", head: true }).like("title", `${TAG}-bulk%`);
    expect(left.count).toBe(0);
  });

  it("bulk insert of 11 images for one work is rejected", async () => {
    const w = await mustInsertWork(owner.client, "bulkimg");
    const rows = Array.from({ length: 11 }, (_, i) => image(w.id, i + 1));
    const r = await owner.client.from("work_images").insert(rows);
    expect(r.error?.code).toBe("42501");
  });

  it("demo bulk insert pushing uploads past 30 is rejected", async () => {
    await cleanDemoWorks();
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) ids.push((await mustInsertWork(demo.client, `bu${i}`)).id);
    const rows = ids.flatMap((id) => Array.from({ length: 7 }, (_, k) => image(id, k + 1, "portfolio-demo")));
    const r = await demo.client.from("work_images").insert(rows); // 35 rows
    expect(r.error?.code).toBe("42501");
    const left = await admin.from("demo_uploads").select("id", { count: "exact", head: true });
    expect(left.count).toBe(0);
    await cleanDemoWorks();
  });
});
