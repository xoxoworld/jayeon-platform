import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { fetchCategories, fetchFaqs, fetchSiteStats, fetchWorks } from "@/lib/data/queries";
import { createPublicClient } from "@/lib/supabase/public";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { serviceClient } from "./helpers";

const SEED_WORKS = 93;
const admin = serviceClient();
let hiddenId: number;

// Never mutate seed rows: this DB also serves the deployed demo. Use an own unpublished fixture.
beforeAll(async () => {
  const { data, error } = await admin
    .from("works")
    .insert({ category_slug: "steel", title: `${FIXTURE_PREFIX}data-hidden`, is_published: false, sort_order: -1 })
    .select("id")
    .single();
  if (error) throw error;
  hiddenId = data.id;
});

afterAll(async () => {
  await admin.from("works").delete().eq("id", hiddenId);
});

describe("public data queries", () => {
  it("returns published seed works only, in sort order", async () => {
    const { data: works, ok } = await fetchWorks(createPublicClient());
    expect(ok).toBe(true);
    expect(works).toHaveLength(SEED_WORKS);
    expect(works.some((w) => w.id === hiddenId)).toBe(false);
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

  it("returns [] instead of throwing when Supabase is unreachable", async () => {
    const broken = createClient("http://127.0.0.1:9", "invalid-key", { auth: { persistSession: false } });
    expect(await fetchWorks(broken)).toEqual({ data: [], ok: false });
    expect(await fetchFaqs(broken)).toEqual({ data: [], ok: false });
    expect(await fetchSiteStats(broken)).toEqual({ data: [], ok: false });
    expect(await fetchCategories(broken)).toEqual({ data: [], ok: false });
  }, 60_000);
});
