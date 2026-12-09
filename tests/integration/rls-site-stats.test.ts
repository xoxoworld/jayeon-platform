import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seedDatabase } from "@/scripts/seed";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
const KEYS = ["career", "projects", "fields", "rehire"];

type U = { id: string; client: SupabaseClient };
let owner: U, staff: U, demo: U;
type Row = { key: string; is_demo: boolean; label: string; value: number; suffix: string; sort_order: number };
let saved: Row[] = [];
let createdDemoKeys: string[] = [];

const payload = (value: number, label = "L") => KEYS.map((key) => ({ key, label: `${label}-${key}`, value, suffix: "s" }));

async function all(isDemo: boolean): Promise<Row[]> {
  const { data, error } = await admin.from("site_stats").select("*").eq("is_demo", isDemo).order("sort_order");
  if (error) throw error;
  return data as Row[];
}

beforeAll(async () => {
  [owner, staff, demo] = await Promise.all([
    createTestUser("owner", "rlsstats"),
    createTestUser("staff", "rlsstats"),
    createTestUser("demo", "rlsstats"),
  ]);
  const { data, error } = await admin.from("site_stats").select("*");
  if (error) throw error;
  saved = data as Row[];
  // A fresh reset has no demo copies yet: create the missing ones (removed again in afterAll).
  const missing = saved.filter((r) => !r.is_demo && !saved.some((d) => d.is_demo && d.key === r.key));
  if (missing.length) {
    const { error: e } = await admin.from("site_stats").insert(missing.map((r) => ({ ...r, is_demo: true })));
    if (e) throw e;
    createdDemoKeys = missing.map((r) => r.key);
  }
});

afterAll(async () => {
  if (createdDemoKeys.length) await admin.from("site_stats").delete().eq("is_demo", true).in("key", createdDemoKeys);
  const { error } = await admin.from("site_stats").upsert(saved.filter((r) => !createdDemoKeys.includes(r.key) || !r.is_demo), { onConflict: "key,is_demo" });
  if (error) console.error("restore site_stats failed", error);
  for (const u of [owner, staff, demo]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("site_stats permissions", () => {
  it("anon reads only the 4 real stats", async () => {
    const { data, error } = await anon.from("site_stats").select("key, is_demo");
    expect(error).toBeNull();
    expect(data).toHaveLength(4);
    expect(data!.every((r) => !r.is_demo)).toBe(true);
    expect(data!.map((r) => r.key).sort()).toEqual([...KEYS].sort());
  });

  it("demo reads and saves only demo stats; real stats unchanged", async () => {
    const realBefore = await all(false);
    const { data } = await demo.client.from("site_stats").select("is_demo");
    expect(data).toHaveLength(4);
    expect(data!.every((r) => r.is_demo)).toBe(true);
    const { error } = await demo.client.rpc("save_site_stats", { p_stats: payload(7, "demo") });
    expect(error).toBeNull();
    const demoAfter = await all(true);
    expect(demoAfter.map((r) => r.value)).toEqual([7, 7, 7, 7]);
    expect(await all(false)).toEqual(realBefore);
  });

  it("owner and staff save real stats; demo stats unchanged", async () => {
    for (const [who, value] of [[owner, 11], [staff, 12]] as const) {
      const demoBefore = await all(true);
      const { data } = await who.client.from("site_stats").select("is_demo");
      expect(data).toHaveLength(4);
      expect(data!.every((r) => !r.is_demo)).toBe(true);
      const { error } = await who.client.rpc("save_site_stats", { p_stats: payload(value, "real") });
      expect(error).toBeNull();
      expect((await all(false)).map((r) => r.value)).toEqual([value, value, value, value]);
      expect(await all(true)).toEqual(demoBefore);
    }
  });

  it("save_site_stats changes nothing when one key is refused", async () => {
    const before = await all(false);
    // 4 entries (the first 3 valid, applied before the refusal), so the all-or-nothing rollback is what is tested.
    const bad = [...payload(99).slice(0, 3), { key: "nope", label: "x", value: 1, suffix: "" }];
    const { error } = await owner.client.rpc("save_site_stats", { p_stats: bad });
    expect(error?.code).toBe("42501");
    expect(await all(false)).toEqual(before);
  });

  it("nobody can insert or delete site_stats", async () => {
    for (const who of [owner, staff, demo]) {
      const ins = await who.client.from("site_stats").insert({ key: "extra", label: "x", value: 1, suffix: "", sort_order: 9 });
      expect(ins.error).not.toBeNull();
      const del = await who.client.from("site_stats").delete().neq("key", "zzz").select();
      expect(del.error ?? del.data).toSatisfy((v: unknown) => v !== null && (!Array.isArray(v) || v.length === 0));
    }
    expect(await all(false)).toHaveLength(4);
    expect(await all(true)).toHaveLength(4);
  });

  it("value below zero is rejected", async () => {
    const { error } = await admin.from("site_stats").update({ value: -1 }).eq("key", "career").eq("is_demo", false);
    expect(error?.code).toBe("23514");
    const viaRpc = await owner.client.rpc("save_site_stats", { p_stats: payload(-1) });
    expect(viaRpc.error?.code).toBe("23514");
  });

  it("direct updates stay inside the caller's scope", async () => {
    const realBefore = await all(false);
    const demoBefore = await all(true);
    const d = await demo.client.from("site_stats").update({ value: 1 }).eq("is_demo", false).select();
    expect(d.data ?? []).toEqual([]);
    for (const who of [owner, staff]) {
      const r = await who.client.from("site_stats").update({ value: 1 }).eq("is_demo", true).select();
      expect(r.data ?? []).toEqual([]);
    }
    expect(await all(false)).toEqual(realBefore);
    expect(await all(true)).toEqual(demoBefore);
  });

  it("demo cannot flip is_demo (column grant)", async () => {
    const r = await demo.client.from("site_stats").update({ is_demo: false }).eq("key", "career");
    expect(r.error?.code).toBe("42501");
  });

  it("over-long label or suffix is rejected", async () => {
    const a = await demo.client.rpc("save_site_stats", { p_stats: payload(1, "x".repeat(31)) });
    expect(a.error?.code).toBe("23514");
    const b = await demo.client.rpc("save_site_stats", { p_stats: payload(1).map((s) => ({ ...s, suffix: "s".repeat(11) })) });
    expect(b.error?.code).toBe("23514");
  });

  it("save_site_stats requires an array of exactly 4", async () => {
    for (const bad of [[], payload(1).slice(0, 3), { key: "career" }]) {
      const r = await owner.client.rpc("save_site_stats", { p_stats: bad });
      expect(r.error?.code).toBe("22023");
    }
  });

  it("seed upsert keeps demo rows", async () => {
    await seedDatabase(admin);
    expect(await all(true)).toHaveLength(4);
    expect(await all(false)).toHaveLength(4);
  });
});
