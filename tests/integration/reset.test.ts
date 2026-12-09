import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { cleanupStorage, resetDemo, restoreDemoCredentials } from "../../scripts/reset";
import { anonClient, serviceClient } from "./helpers";

const admin = serviceClient();
const RUN = Date.now().toString(36);

const seedCount = async () =>
  (await admin.from("inquiries").select("id", { count: "exact", head: true }).eq("source", "seed")).count;

async function demoUserId() {
  const users = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users;
  return users.find((u) => u.email === process.env.DEMO_EMAIL)!.id;
}

afterAll(async () => {
  await admin.from("inquiries").delete().like("name", `${FIXTURE_PREFIX}${RUN}%`);
  await resetDemo(admin); // leave the shared DB in its normal seeded state
});

describe("resetDemo", () => {
  it("restores the 12 seed inquiries to their seeded status", async () => {
    await resetDemo(admin);
    const one = await admin.from("inquiries").select("id, status").eq("source", "seed").limit(1).single();
    const original = one.data!.status;
    await admin
      .from("inquiries")
      .update({ status: original === "closed" ? "new" : "closed" })
      .eq("id", one.data!.id);
    const result = await resetDemo(admin);
    expect(result.inquiries).toBe(12);
    expect(await seedCount()).toBe(12);
    const statuses = (await admin.from("inquiries").select("status").eq("source", "seed")).data!.map((r) => r.status);
    expect(statuses.filter((s) => s === "new")).toHaveLength(3);
    expect(statuses.filter((s) => s === "closed")).toHaveLength(3);
  });

  it("deletes public inquiries older than 7 days and keeps recent ones", async () => {
    const day = 24 * 3600 * 1000;
    const rows = [
      { name: `${FIXTURE_PREFIX}${RUN}old`, created_at: new Date(Date.now() - 8 * day).toISOString() },
      { name: `${FIXTURE_PREFIX}${RUN}new`, created_at: new Date(Date.now() - 1 * day).toISOString() },
    ].map((r) => ({ ...r, source: "public", phone: "010-0000-0000", detail: "테스트 문의 내용입니다." }));
    const ins = await admin.from("inquiries").insert(rows);
    expect(ins.error).toBeNull();
    await resetDemo(admin);
    const left = (await admin.from("inquiries").select("name").like("name", `${FIXTURE_PREFIX}${RUN}%`)).data!;
    expect(left.map((r) => r.name)).toEqual([`${FIXTURE_PREFIX}${RUN}new`]);
  });

  it("reset removes demo works and demo upload counts, keeps owner works", async () => {
    const base = { category_slug: "residence", is_published: true };
    const demo = await admin
      .from("works")
      .insert({ ...base, title: `${FIXTURE_PREFIX}${RUN}demo` })
      .select("id")
      .single();
    const own = await admin.from("works").insert({ ...base, title: `${FIXTURE_PREFIX}${RUN}own` }).select("id").single();
    expect(demo.error).toBeNull();
    expect((await admin.from("works").update({ is_demo: true }).eq("id", demo.data!.id)).error).toBeNull(); // insert trigger forces false
    expect(own.error).toBeNull();
    expect((await admin.from("demo_uploads").insert({})).error).toBeNull();
    await resetDemo(admin);
    const left = await admin.from("works").select("id").in("id", [demo.data!.id, own.data!.id]);
    expect(left.data!.map((r) => r.id)).toEqual([own.data!.id]);
    expect((await admin.from("demo_uploads").select("id", { count: "exact", head: true })).count).toBe(0);
    await admin.from("works").delete().eq("id", own.data!.id);
  });

  const faqCols = "question, answer, sort_order, is_published";

  it("reset rebuilds demo faqs from real faqs", async () => {
    await resetDemo(admin);
    const real = (await admin.from("faqs").select(faqCols).eq("is_demo", false).order("sort_order").order("id")).data!;
    expect(real.length).toBeGreaterThan(0);
    const demo = await admin.from("faqs").select("id").eq("is_demo", true).limit(1).single();
    expect((await admin.from("faqs").delete().eq("id", demo.data!.id)).error).toBeNull();
    const add = await admin
      .from("faqs")
      .insert({ question: `${FIXTURE_PREFIX}${RUN}demo-faq`, answer: "a", sort_order: 99, is_demo: true });
    expect(add.error).toBeNull();
    await resetDemo(admin);
    const after = (await admin.from("faqs").select(faqCols).eq("is_demo", true).order("sort_order").order("id")).data!;
    expect(after).toEqual(real);
  });

  it("reset keeps owner-created faqs", async () => {
    const q = `${FIXTURE_PREFIX}${RUN}own-faq`;
    const own = await admin.from("faqs").insert({ question: q, answer: "a", sort_order: 98 }).select("id").single();
    expect(own.error).toBeNull();
    await resetDemo(admin);
    const real = await admin.from("faqs").select("id, is_demo").eq("id", own.data!.id);
    expect(real.data).toEqual([{ id: own.data!.id, is_demo: false }]);
    const copies = await admin.from("faqs").select("id").eq("is_demo", true).eq("question", q);
    expect(copies.data).toHaveLength(1); // also copied into the demo set
    await admin.from("faqs").delete().eq("question", q);
    await resetDemo(admin);
  });

  it("reset rebuilds demo stats from real stats", async () => {
    await resetDemo(admin);
    const cols = "key, label, value, suffix, sort_order";
    const real = (await admin.from("site_stats").select(cols).eq("is_demo", false).order("key")).data!;
    expect(real.length).toBeGreaterThan(0);
    expect((await admin.from("site_stats").update({ value: 987654, label: "changed" }).eq("is_demo", true)).error).toBeNull();
    await resetDemo(admin);
    const demo = (await admin.from("site_stats").select(cols).eq("is_demo", true).order("key")).data!;
    expect(demo).toEqual(real);
    expect((await admin.from("site_stats").select(cols).eq("is_demo", false).order("key")).data).toEqual(real);
  });

  it("anon cannot execute reset_demo_data", async () => {
    const { error } = await anonClient().rpc("reset_demo_data", { p_inquiries: [], p_owner: null });
    expect(error).not.toBeNull();
  });
});

describe("restoreDemoCredentials", () => {
  it("restores a changed demo password", async () => {
    const id = await demoUserId();
    await admin.auth.admin.updateUserById(id, { password: `changed-${RUN}-x` });
    await restoreDemoCredentials(admin);
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.signInWithPassword({
      email: process.env.DEMO_EMAIL!,
      password: process.env.DEMO_PASSWORD!,
    });
    expect(error).toBeNull();
  });
});

describe("cleanupStorage", () => {
  const up = async (bucket: string, p: string) => {
    const { error } = await admin.storage
      .from(bucket)
      .upload(p, new Blob(["x"], { type: "image/webp" }), { upsert: true, contentType: "image/webp" });
    expect(error).toBeNull();
  };
  const exists = async (bucket: string, p: string) => {
    const i = p.lastIndexOf("/");
    const { data } = await admin.storage.from(bucket).list(p.slice(0, i), { limit: 1000 });
    return (data ?? []).some((o) => o.name === p.slice(i + 1));
  };

  it("empties portfolio-demo, removes stale uploads, keeps fresh ones", async () => {
    const uid = await demoUserId();
    const demoFile = `works/999/${RUN}.webp`;
    const upload = `${uid}/${RUN}.webp`;
    await up("portfolio-demo", demoFile);
    await up("uploads", upload);
    const early = await cleanupStorage(admin);
    expect(early.demo).toBeGreaterThanOrEqual(1);
    expect(await exists("portfolio-demo", demoFile)).toBe(false);
    expect(await exists("uploads", upload)).toBe(true);
    const late = await cleanupStorage(admin, new Date(Date.now() + 25 * 3600 * 1000));
    expect(late.uploads).toBeGreaterThanOrEqual(1);
    expect(await exists("uploads", upload)).toBe(false);
  });

  it("removes orphan work folders but keeps seed files and live work folders", async () => {
    const w = await admin
      .from("works")
      .insert({ category_slug: "residence", title: `${FIXTURE_PREFIX}${RUN}live` })
      .select("id")
      .single();
    expect(w.error).toBeNull();
    const live = `works/${w.data!.id}/${RUN}.webp`;
    const orphan = `works/${900000000 + Math.floor(Math.random() * 90000000)}/${RUN}.webp`;
    await up("portfolio", live);
    await up("portfolio", orphan);
    const seedBefore = ((await admin.storage.from("portfolio").list("works", { limit: 1000 })).data ?? [])
      .filter((o) => o.id)
      .map((o) => o.name);
    expect(seedBefore.length).toBeGreaterThan(0);
    const res = await cleanupStorage(admin);
    expect(res.orphans).toBeGreaterThanOrEqual(1);
    expect(await exists("portfolio", orphan)).toBe(false);
    expect(await exists("portfolio", live)).toBe(true);
    const seedAfter = ((await admin.storage.from("portfolio").list("works", { limit: 1000 })).data ?? [])
      .filter((o) => o.id)
      .map((o) => o.name);
    expect(seedAfter).toEqual(expect.arrayContaining(seedBefore));
    await admin.storage.from("portfolio").remove([live]);
    await admin.from("works").delete().eq("id", w.data!.id);
  });
});
