import { describe, expect, it } from "vitest";
import { getAdminWork, listAdminWorks } from "@/lib/admin/works";

function fakeSupabase(works: unknown[]) {
  const signCalls: string[][] = [];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "order", "maybeSingle"])
    chain[m] = () => chain;
  chain.maybeSingle = () =>
    Promise.resolve({ data: works[0] ?? null, error: null });
  chain.then = (resolve: (v: unknown) => void) =>
    resolve({ data: works, error: null });
  const client = {
    ...chain,
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (p: string) => ({
          data: { publicUrl: `https://pub/${bucket}/${p}` },
        }),
        createSignedUrls: async (paths: string[]) => {
          signCalls.push(paths);
          return {
            data: paths.map((path) => ({
              path,
              signedUrl: `https://signed/${bucket}/${path}`,
            })),
            error: null,
          };
        },
      }),
    },
  };
  return { client: client as never, signCalls };
}

const work = (over: Record<string, unknown>) => ({
  id: 1,
  category_slug: "steel",
  title: "t",
  region_code: null,
  regions: null,
  status: "completed",
  started_on: null,
  scale: null,
  client_type: null,
  summary: null,
  is_featured: false,
  completed_on: null,
  is_published: true,
  is_seed: false,
  is_demo: false,
  sort_order: 0,
  categories: { label: "철골" },
  work_images: [],
  ...over,
});
const img = (id: number, sort_order: number, bucket = "portfolio") => ({
  id,
  path: `p${id}.webp`,
  thumb_path: `p${id}_s.webp`,
  width: 1,
  height: 1,
  sort_order,
  storage_bucket: bucket,
});

describe("admin works", () => {
  it("uses public urls for portfolio and signed urls for portfolio-demo", async () => {
    const { client, signCalls } = fakeSupabase([
      work({ id: 1, work_images: [img(1, 0, "portfolio")] }),
      work({
        id: 2,
        is_demo: true,
        work_images: [img(2, 0, "portfolio-demo")],
      }),
    ]);
    const list = await listAdminWorks(client, {});
    expect(list[0].thumbUrl).toBe("https://pub/portfolio/p1_s.webp");
    expect(list[1].thumbUrl).toBe("https://signed/portfolio-demo/p2_s.webp");
    expect(list[0]).toMatchObject({
      categoryLabel: "철골",
      categorySlug: "steel",
      isDemo: false,
    });
    expect(signCalls).toHaveLength(1);
  });

  it("thumbUrl is the first image by sort_order", async () => {
    const { client } = fakeSupabase([
      work({ work_images: [img(1, 5), img(2, 1), img(3, 3)] }),
    ]);
    const [w] = await listAdminWorks(client, {});
    expect(w.thumbUrl).toBe("https://pub/portfolio/p2_s.webp");
    const detail = await getAdminWork(client, 1);
    expect(detail?.images.map((i) => i.id)).toEqual([2, 3, 1]);
    expect(detail?.images[0]).toMatchObject({
      url: "https://pub/portfolio/p2.webp",
      bucket: "portfolio",
    });
  });

  it("returns null for a missing work", async () => {
    const { client } = fakeSupabase([]);
    expect(await getAdminWork(client, 99)).toBeNull();
  });
});
