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
