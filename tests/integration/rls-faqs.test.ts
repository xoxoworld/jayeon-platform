import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { anonClient, serviceClient } from "./helpers";
import { createTestUser } from "./users";

const admin = serviceClient();
const anon = anonClient();
const TAG = `${FIXTURE_PREFIX}faqs-${Date.now().toString(36)}`;

type U = { id: string; client: SupabaseClient };
let owner: U, staff: U, demo: U, nobody: U;

async function insertFaq(client: SupabaseClient, suffix: string, extra: Record<string, unknown> = {}) {
  return client
    .from("faqs")
    .insert({ question: `${TAG}-${suffix}`, answer: "a", is_published: true, ...extra })
    .select("id, is_demo, sort_order")
    .single();
}

async function mustInsertFaq(client: SupabaseClient, suffix: string, extra: Record<string, unknown> = {}) {
  const r = await insertFaq(client, suffix, extra);
  if (r.error) throw r.error;
  return r.data;
}

async function maxSort(isDemo: boolean): Promise<number> {
  const { data } = await admin
    .from("faqs")
    .select("sort_order")
    .eq("is_demo", isDemo)
    .order("sort_order", { ascending: false })
    .limit(1);
  return data?.[0]?.sort_order ?? -1;
}

async function sortOf(id: number): Promise<number> {
  const { data } = await admin.from("faqs").select("sort_order").eq("id", id).single();
  return data!.sort_order;
}

async function cleanTagged() {
  await admin.from("faqs").delete().like("question", `${TAG}%`);
}

beforeAll(async () => {
  [owner, staff, demo, nobody] = await Promise.all([
    createTestUser("owner", "rlsfaqs"),
    createTestUser("staff", "rlsfaqs"),
    createTestUser("demo", "rlsfaqs"),
    createTestUser(null, "rlsfaqs"),
  ]);
});

afterAll(async () => {
  await admin.from("faqs").delete().like("question", `${FIXTURE_PREFIX}%`);
  for (const u of [owner, staff, demo, nobody]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("visibility", () => {
  it("anon sees no demo faqs", async () => {
    await mustInsertFaq(demo.client, "anon");
    const { data } = await anon.from("faqs").select("is_demo");
    expect((data ?? []).some((r) => r.is_demo)).toBe(false);
    await cleanTagged();
  });

  it("demo reads only demo faqs; owner and staff read only real faqs", async () => {
    await mustInsertFaq(demo.client, "vis-d");
    await mustInsertFaq(owner.client, "vis-r");
    const d = await demo.client.from("faqs").select("is_demo");
    expect(d.data!.length).toBeGreaterThan(0);
    expect(d.data!.every((r) => r.is_demo)).toBe(true);
    for (const u of [owner, staff]) {
      const r = await u.client.from("faqs").select("is_demo");
      expect(r.data!.length).toBeGreaterThan(0);
      expect(r.data!.every((x) => !x.is_demo)).toBe(true);
    }
    await cleanTagged();
  });
});

describe("insert", () => {
  it("client-sent is_demo or sort_order is refused", async () => {
    const a = await insertFaq(demo.client, "bad-isdemo", { is_demo: false });
    expect(a.error?.code).toBe("42501");
    const b = await insertFaq(demo.client, "bad-sort", { sort_order: 0 });
    expect(b.error).not.toBeNull();
  });

  it("new faq goes to the end of its own scope", async () => {
    const realMax = await maxSort(false);
    const o = await mustInsertFaq(owner.client, "end-r");
    expect(o.is_demo).toBe(false);
    expect(o.sort_order).toBe(realMax + 1);
    const demoMax = await maxSort(true);
    const d = await mustInsertFaq(demo.client, "end-d");
    expect(d.is_demo).toBe(true);
    expect(d.sort_order).toBe(demoMax + 1);
    await cleanTagged();
  });

  it("nobody (no profile) cannot insert faqs", async () => {
    const r = await insertFaq(nobody.client, "nobody");
    expect(r.error).not.toBeNull();
  });

  it("demo faq rows are limited to 20", async () => {
    const existing = await admin.from("faqs").select("id", { count: "exact", head: true }).eq("is_demo", true);
    const room = 20 - (existing.count ?? 0);
    for (let i = 0; i < room; i++) await mustInsertFaq(demo.client, `q${i}`);
    const over = await insertFaq(demo.client, "q-over");
    expect(over.error?.code).toBe("42501");
    await cleanTagged();
  });
});

describe("update and delete", () => {
  it("demo cannot update a real faq", async () => {
    const f = await mustInsertFaq(owner.client, "upd-r");
    const r = await demo.client.from("faqs").update({ answer: "hacked" }).eq("id", f.id).select("id");
    expect(r.data ?? []).toEqual([]);
    await cleanTagged();
  });

  it("owner cannot update a demo faq", async () => {
    const f = await mustInsertFaq(demo.client, "upd-d");
    const r = await owner.client.from("faqs").update({ answer: "hacked" }).eq("id", f.id).select("id");
    expect(r.data ?? []).toEqual([]);
    await cleanTagged();
  });

  it("staff cannot delete a faq", async () => {
    const f = await mustInsertFaq(owner.client, "del-s");
    const r = await staff.client.from("faqs").delete().eq("id", f.id).select("id");
    expect(r.data ?? []).toEqual([]);
    await cleanTagged();
  });

  it("owner can delete a real faq", async () => {
    const f = await mustInsertFaq(owner.client, "del-o");
    const r = await owner.client.from("faqs").delete().eq("id", f.id).select("id");
    expect(r.data).toHaveLength(1);
  });

  it("demo can delete a demo faq", async () => {
    const f = await mustInsertFaq(demo.client, "del-d");
    const r = await demo.client.from("faqs").delete().eq("id", f.id).select("id");
    expect(r.data).toHaveLength(1);
  });
});

describe("move_faq", () => {
  it("swaps sort_order with the neighbour in the same scope", async () => {
    const a = await mustInsertFaq(owner.client, "mv-a");
    const b = await mustInsertFaq(owner.client, "mv-b");
    const { data, error } = await owner.client.rpc("move_faq", { p_id: b.id, p_direction: "up" });
    expect(error).toBeNull();
    expect(data).toBe(true);
    expect(await sortOf(b.id)).toBe(a.sort_order);
    expect(await sortOf(a.id)).toBe(b.sort_order);
    const back = await owner.client.rpc("move_faq", { p_id: b.id, p_direction: "down" });
    expect(back.data).toBe(true);
    expect(await sortOf(b.id)).toBe(b.sort_order);
    await cleanTagged();
  });

  it("swaps with an unpublished neighbour", async () => {
    const a = await mustInsertFaq(owner.client, "mu-a", { is_published: false });
    const b = await mustInsertFaq(owner.client, "mu-b");
    const { data } = await owner.client.rpc("move_faq", { p_id: b.id, p_direction: "up" });
    expect(data).toBe(true);
    expect(await sortOf(b.id)).toBe(a.sort_order);
    expect(await sortOf(a.id)).toBe(b.sort_order);
    await cleanTagged();
  });

  it("at the edge returns false and changes nothing", async () => {
    const a = await mustInsertFaq(owner.client, "me-a");
    const down = await owner.client.rpc("move_faq", { p_id: a.id, p_direction: "down" });
    expect(down.error).toBeNull();
    expect(down.data).toBe(false);
    expect(await sortOf(a.id)).toBe(a.sort_order);
    await cleanTagged();
  });

  it("by demo on a real faq returns false and changes nothing", async () => {
    const a = await mustInsertFaq(owner.client, "md-a");
    const b = await mustInsertFaq(owner.client, "md-b");
    const r = await demo.client.rpc("move_faq", { p_id: b.id, p_direction: "up" });
    expect(r.data).toBe(false);
    expect(await sortOf(b.id)).toBe(b.sort_order);
    expect(await sortOf(a.id)).toBe(a.sort_order);
    await cleanTagged();
  });
});

describe("direct PostgREST path (isolation)", () => {
  it("demo cannot flip is_demo on its own row (column grant)", async () => {
    const f = await mustInsertFaq(demo.client, "col-d");
    const r = await demo.client.from("faqs").update({ is_demo: false }).eq("id", f.id);
    expect(r.error?.code).toBe("42501");
    await cleanTagged();
  });

  it("demo insert with is_seed is refused", async () => {
    const r = await insertFaq(demo.client, "seed-d", { is_seed: true });
    expect(r.error?.code).toBe("42501");
  });

  it("demo bulk update cannot touch real faqs", async () => {
    const f = await mustInsertFaq(owner.client, "bulk-r");
    const r = await demo.client.from("faqs").update({ answer: "hacked" }).eq("is_demo", false).select("id");
    expect(r.data ?? []).toEqual([]);
    const { data } = await admin.from("faqs").select("answer").eq("id", f.id).single();
    expect(data!.answer).toBe("a");
    await cleanTagged();
  });

  it("owner and staff cannot touch demo faqs", async () => {
    const f = await mustInsertFaq(demo.client, "bulk-d");
    for (const u of [owner, staff]) {
      const r = await u.client.from("faqs").update({ answer: "hacked" }).eq("is_demo", true).select("id");
      expect(r.data ?? []).toEqual([]);
    }
    const { data } = await admin.from("faqs").select("answer").eq("id", f.id).single();
    expect(data!.answer).toBe("a");
    await cleanTagged();
  });

  it("staff can update and move a real faq, but not update a demo faq", async () => {
    const a = await mustInsertFaq(owner.client, "st-a");
    const b = await mustInsertFaq(owner.client, "st-b");
    const upd = await staff.client.from("faqs").update({ answer: "staff-edit" }).eq("id", a.id).select("id");
    expect(upd.data).toHaveLength(1);
    const mv = await staff.client.rpc("move_faq", { p_id: b.id, p_direction: "up" });
    expect(mv.data).toBe(true);
    expect(await sortOf(b.id)).toBe(a.sort_order);
    const d = await mustInsertFaq(demo.client, "st-d");
    const dr = await staff.client.from("faqs").update({ answer: "hacked" }).eq("id", d.id).select("id");
    expect(dr.data ?? []).toEqual([]);
    await cleanTagged();
  });
});

describe("length limits", () => {
  it("an over-long or empty question/answer is rejected by the database", async () => {
    const longAnswer = await insertFaq(demo.client, "len-a", { answer: "x".repeat(2001) });
    expect(longAnswer.error?.code).toBe("23514");
    const longQuestion = await admin.from("faqs").insert({ question: "q".repeat(201), answer: "a", is_demo: true });
    expect(longQuestion.error?.code).toBe("23514");
    const empty = await admin.from("faqs").insert({ question: `${TAG}-e`, answer: "", is_demo: true });
    expect(empty.error?.code).toBe("23514");
    await cleanTagged();
  });
});
