import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { fetchCategories, fetchFaqs, fetchRegions, fetchSiteStats, fetchWorks } from "@/lib/data/queries";
import { createPublicClient } from "@/lib/supabase/public";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { serviceClient } from "./helpers";

const SEED_WORKS = 93;
const admin = serviceClient();
let hiddenId: number;
let photolessId: number;

// Never mutate seed rows: this DB also serves the deployed demo. Use an own unpublished fixture.
beforeAll(async () => {
  const { data, error } = await admin
    .from("works")
    .insert({ category_slug: "steel", title: `${FIXTURE_PREFIX}data-hidden`, is_published: false, sort_order: -1 })
    .select("id")
    .single();
  if (error) throw error;
  hiddenId = data.id;
  const photoless = await admin
    .from("works")
    .insert({ category_slug: "steel", title: `${FIXTURE_PREFIX}data-photoless`, is_published: true, sort_order: -1 })
    .select("id")
    .single();
  if (photoless.error) throw photoless.error;
  photolessId = photoless.data.id;
});

afterAll(async () => {
  await admin.from("works").delete().in("id", [hiddenId, photolessId]);
});

describe("public data queries", () => {
  it("returns published seed works only, in sort order", async () => {
    const { data: works, ok } = await fetchWorks(createPublicClient());
    expect(ok).toBe(true);
    expect(works).toHaveLength(SEED_WORKS);
    expect(works.some((w) => w.id === hiddenId)).toBe(false);
  });

  it("drops works without images", async () => {
    const { data: works } = await fetchWorks(createPublicClient());
    expect(works.some((w) => w.id === photolessId)).toBe(false);
  });

  it("resolves public storage URLs and category labels", async () => {
    const {
      data: [first],
    } = await fetchWorks(createPublicClient());
    expect(first.coverUrl).toContain("/storage/v1/object/public/portfolio/works/");
    expect(first.images[0].thumbUrl).toMatch(/_s\.webp$/);
    expect(first.categoryLabel).not.toBe("");
  });

  it("returns categories, faqs and stats in sort order", async () => {
    const client = createPublicClient();
    expect((await fetchCategories(client)).data.map((c) => c.slug)).toEqual([
      "steel",
      "residence",
      "commercial",
      "civil",
      "floor",
    ]);
    expect((await fetchFaqs(client)).data).toHaveLength(7);
    expect((await fetchSiteStats(client)).data.map((s) => s.value)).toEqual([15, 500, 5, 92]);
  });

  it("fills region and status on seed works", async () => {
    const { data: works } = await fetchWorks(createPublicClient());
    const withRegion = works.filter((w) => w.region);
    expect(withRegion.length).toBeGreaterThan(0);
    expect(withRegion[0].region?.name).toBeTruthy();
    expect(typeof withRegion[0].region?.lat).toBe("number");
    expect(works.every((w) => w.status === "in_progress" || w.status === "completed")).toBe(true);
  });

  it("returns the 66 regions in sort order", async () => {
    const { data, ok } = await fetchRegions(createPublicClient());
    expect(ok).toBe(true);
    expect(data).toHaveLength(66);
    expect(data[0]).toEqual(expect.objectContaining({ code: expect.any(String), sido: expect.any(String), lat: expect.any(Number) }));
  });

  it("returns [] instead of throwing when Supabase is unreachable", async () => {
    const broken = createClient("http://127.0.0.1:9", "invalid-key", { auth: { persistSession: false } });
    expect(await fetchWorks(broken)).toEqual({ data: [], ok: false });
    expect(await fetchFaqs(broken)).toEqual({ data: [], ok: false });
    expect(await fetchSiteStats(broken)).toEqual({ data: [], ok: false });
    expect(await fetchCategories(broken)).toEqual({ data: [], ok: false });
  }, 60_000);
});
