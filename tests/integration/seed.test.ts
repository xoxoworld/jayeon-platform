import { afterAll, describe, expect, it } from "vitest";
import { seedDatabase } from "../../scripts/seed";
import { cleanupFixtures, FIXTURE_PREFIX } from "../../lib/seed/fixtures";
import { serviceClient } from "./helpers";

const admin = serviceClient();
const countSeedWorks = async () =>
  (await admin.from("works").select("id", { count: "exact", head: true }).eq("is_seed", true)).count;

afterAll(async () => {
  await seedDatabase(admin); // leave the shared DB in its normal seeded state
});

describe("seedDatabase", () => {
  it("is atomic: a failing re-seed leaves the existing works untouched", async () => {
    const before = await countSeedWorks();
    expect(before).toBeGreaterThan(0);
    // Duplicate legacy ids violate works.legacy_id unique — the insert fails mid-seed.
    const broken = [
      { id: 990001, cat: "steel" },
      { id: 990001, cat: "steel" },
    ];
    await expect(seedDatabase(admin, { works: broken })).rejects.toThrow();
    expect(await countSeedWorks()).toBe(before);
  });
});

describe("seeded works", () => {
  it("seeded works have null cover_path and one image each", async () => {
    await seedDatabase(admin);
    const { data, error } = await admin.from("works").select("id, cover_path, work_images(id)").eq("is_seed", true);
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
    for (const w of data!) {
      expect(w.cover_path).toBeNull();
      expect(w.work_images).toHaveLength(1);
    }
  });
});

describe("cleanupFixtures", () => {
  it("removes leftover test rows from an interrupted run, and nothing else", async () => {
    const before = await countSeedWorks();
    const leftover = await admin
      .from("works")
      .insert({ category_slug: "steel", title: `${FIXTURE_PREFIX}leftover`, is_published: true })
      .select("id")
      .single();
    expect(leftover.error).toBeNull();
    await admin.from("faqs").insert({ question: `${FIXTURE_PREFIX}leftover`, answer: "a" });

    await cleanupFixtures(admin);

    const works = await admin.from("works").select("id").like("title", `${FIXTURE_PREFIX}%`);
    const faqs = await admin.from("faqs").select("id").like("question", `${FIXTURE_PREFIX}%`);
    expect(works.data).toEqual([]);
    expect(faqs.data).toEqual([]);
    expect(await countSeedWorks()).toBe(before);
  });
});

describe("seed accounts", () => {
  it("seed creates owner and demo profiles from env", async () => {
    await seedDatabase(admin);
    const users = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users;
    const byEmail = (e: string) => users.find((u) => u.email === e)?.id;
    const ownerId = byEmail(process.env.OWNER_EMAIL!);
    const demoId = byEmail(process.env.DEMO_EMAIL!);
    expect(ownerId).toBeTruthy();
    expect(demoId).toBeTruthy();
    const roles = await admin.from("profiles").select("id, role").in("id", [ownerId!, demoId!]);
    expect(Object.fromEntries(roles.data!.map((r) => [r.id, r.role]))).toEqual({ [ownerId!]: "owner", [demoId!]: "demo" });
  });
});

describe("seed demo copies", () => {
  it("seed builds demo copies of faqs and stats", async () => {
    await admin.from("faqs").delete().eq("is_demo", true);
    await admin.from("site_stats").delete().eq("is_demo", true);
    await seedDatabase(admin);
    const faqCols = "question, answer, sort_order, is_published";
    const realFaqs = (await admin.from("faqs").select(faqCols).eq("is_demo", false).order("sort_order").order("id")).data!;
    const demoFaqs = (await admin.from("faqs").select(faqCols).eq("is_demo", true).order("sort_order").order("id")).data!;
    expect(realFaqs.length).toBeGreaterThan(0);
    expect(demoFaqs).toEqual(realFaqs);
    const statCols = "key, label, value, suffix, sort_order";
    const realStats = (await admin.from("site_stats").select(statCols).eq("is_demo", false).order("key")).data!;
    const demoStats = (await admin.from("site_stats").select(statCols).eq("is_demo", true).order("key")).data!;
    expect(realStats.length).toBeGreaterThan(0);
    expect(demoStats).toEqual(realStats);
  });
});
