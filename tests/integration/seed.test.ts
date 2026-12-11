import { afterAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { seedDatabase } from "../../scripts/seed";
import type { LegacyWork } from "../../lib/seed/mapWorks";
import { parseWorkDetails } from "../../lib/seed/workDetails";
import { cleanupFixtures, FIXTURE_PREFIX } from "../../lib/seed/fixtures";
import { serviceClient } from "./helpers";

const admin = serviceClient();
const countSeedWorks = async () =>
  (await admin.from("works").select("id", { count: "exact", head: true }).eq("is_seed", true)).count;
const details = parseWorkDetails(
  JSON.parse(readFileSync(path.join(process.cwd(), "supabase/seed/work-details.json"), "utf8")),
);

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

describe("reseed keeps ids", () => {
  const idsByLegacy = async () => {
    const { data, error } = await admin.from("works").select("id, legacy_id").eq("is_seed", true);
    expect(error).toBeNull();
    return new Map(data!.map((w) => [w.legacy_id as number, w.id as number]));
  };

  it("re-seeding keeps work ids", async () => {
    await seedDatabase(admin);
    const before = await idsByLegacy();
    expect(before.size).toBeGreaterThan(0);
    await seedDatabase(admin);
    expect(await idsByLegacy()).toEqual(before);
  });

  it("re-seeding restores seed fields an admin changed, and removes seed rows no longer listed", async () => {
    await seedDatabase(admin);
    const works = JSON.parse(readFileSync(path.join(process.cwd(), "supabase/seed/works.json"), "utf8")) as LegacyWork[];
    const target = works[1];
    const targetDetail = details.find((d) => d.legacy_id === target.id)!;
    await admin.from("works").update({ title: "__changed__", is_published: false }).eq("legacy_id", target.id);

    await seedDatabase(admin, { works: works.slice(1) });
    expect((await admin.from("works").select("id").eq("legacy_id", works[0].id)).data).toEqual([]);

    await seedDatabase(admin);
    const row = (await admin.from("works").select("title, is_published, work_images(id)").eq("legacy_id", target.id).single()).data!;
    expect(row).toMatchObject({ title: targetDetail.title, is_published: true });
    expect(row.work_images).toHaveLength(1);
  });

  it("seeded works carry their details", async () => {
    await seedDatabase(admin);
    expect(details.length).toBeGreaterThan(0);
    const { data, error } = await admin
      .from("works")
      .select("legacy_id, title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured")
      .in("legacy_id", details.map((d) => d.legacy_id));
    expect(error).toBeNull();
    const byId = new Map(data!.map((w) => [w.legacy_id, w]));
    for (const d of details) expect(byId.get(d.legacy_id)).toEqual(d);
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
