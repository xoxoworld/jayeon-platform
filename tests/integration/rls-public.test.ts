import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FIXTURE_PREFIX } from "@/lib/seed/fixtures";
import { workImagePath, workThumbPath } from "@/lib/seed/mapWorks";
import { anonClient, serviceClient } from "./helpers";

const admin = serviceClient();
const anon = anonClient();
const TAG = `${FIXTURE_PREFIX}rls-${Date.now()}`;
// Point fixtures at an image that exists, so a run interrupted before afterAll
// can't leave a broken card on the live portfolio (cleanupFixtures removes it later).
const SEED_IMAGE = 5878;
let publishedWorkId: number;
let hiddenWorkId: number;
let hiddenFaqId: number;

beforeAll(async () => {
  const works = await admin
    .from("works")
    .insert([
      { category_slug: "steel", title: `${TAG}-published`, is_published: true },
      { category_slug: "steel", title: `${TAG}-hidden`, is_published: false },
    ])
    .select("id, is_published");
  if (works.error) throw works.error;
  publishedWorkId = works.data.find((w) => w.is_published)!.id;
  hiddenWorkId = works.data.find((w) => !w.is_published)!.id;
  const images = await admin.from("work_images").insert([
    { work_id: publishedWorkId, path: workImagePath(SEED_IMAGE), thumb_path: workThumbPath(SEED_IMAGE) },
    { work_id: hiddenWorkId, path: workImagePath(SEED_IMAGE), thumb_path: workThumbPath(SEED_IMAGE) },
  ]);
  if (images.error) throw images.error;
  const faq = await admin
    .from("faqs")
    .insert({ question: `${TAG}-q`, answer: "a", is_published: false })
    .select("id")
    .single();
  if (faq.error) throw faq.error;
  hiddenFaqId = faq.data.id;
});

afterAll(async () => {
  await admin.from("works").delete().like("title", `${TAG}%`);
  await admin.from("faqs").delete().like("question", `${TAG}%`);
});

describe("anon (public visitor) access", () => {
  it("reads published works", async () => {
    const { data, error } = await anon.from("works").select("id").eq("id", publishedWorkId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("cannot read unpublished works", async () => {
    const { data } = await anon.from("works").select("id").eq("id", hiddenWorkId);
    expect(data).toEqual([]);
  });

  it("cannot read images of unpublished works", async () => {
    const { data } = await anon.from("work_images").select("id").eq("work_id", hiddenWorkId);
    expect(data).toEqual([]);
    const visible = await anon.from("work_images").select("id").eq("work_id", publishedWorkId);
    expect(visible.data).toHaveLength(1);
  });

  it("cannot read unpublished faqs", async () => {
    const { data } = await anon.from("faqs").select("id").eq("id", hiddenFaqId);
    expect(data).toEqual([]);
  });

  it("reads categories and site_stats", async () => {
    const categories = await anon.from("categories").select("slug");
    expect(categories.error).toBeNull();
    expect(categories.data?.length).toBeGreaterThan(0);
    const stats = await anon.from("site_stats").select("key");
    expect(stats.error).toBeNull();
  });

  it.each<[string, Record<string, unknown>]>([
    ["works", { category_slug: "steel", title: `${TAG}-anon` }],
    ["faqs", { question: `${TAG}-anon`, answer: "x" }],
    ["site_stats", { key: `${TAG}`, label: "x", value: 1 }],
    ["categories", { slug: `${TAG}`, label: "x", sort_order: 9 }],
  ])("cannot insert into %s", async (table, row) => {
    const { error } = await anon.from(table).insert(row);
    expect(error).not.toBeNull();
  });

  it("cannot update or delete published rows", async () => {
    const upd = await anon.from("works").update({ title: "hacked" }).eq("id", publishedWorkId).select("id");
    expect(upd.data ?? []).toHaveLength(0);
    const del = await anon.from("works").delete().eq("id", publishedWorkId).select("id");
    expect(del.data ?? []).toHaveLength(0);
    const still = await admin.from("works").select("title").eq("id", publishedWorkId).single();
    expect(still.data?.title).toBe(`${TAG}-published`);
  });
});
