import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { fetchCategories, fetchFaqs, fetchSiteStats, fetchWorks } from "@/lib/data/queries";
import { createPublicClient } from "@/lib/supabase/public";
import { serviceClient } from "./helpers";

const SEED_WORKS = 93;
const admin = serviceClient();
let hiddenId: number;

beforeAll(async () => {
  const { data } = await admin.from("works").select("id").eq("is_seed", true).order("sort_order").limit(1).single();
  hiddenId = data!.id;
  await admin.from("works").update({ is_published: false }).eq("id", hiddenId);
});

afterAll(async () => {
  await admin.from("works").update({ is_published: true }).eq("id", hiddenId);
});

describe("public data queries", () => {
  it("returns published seed works only, in sort order", async () => {
    const { data: works, ok } = await fetchWorks(createPublicClient());
    expect(ok).toBe(true);
    expect(works).toHaveLength(SEED_WORKS - 1);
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
