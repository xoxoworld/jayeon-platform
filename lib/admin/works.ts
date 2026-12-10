import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClientType, WorkStatus } from "@/lib/data/types";

type Bucket = "portfolio" | "portfolio-demo";

export type AdminWork = {
  id: number;
  title: string | null;
  categorySlug: string;
  categoryLabel: string;
  regionCode: string | null;
  regionName: string | null;
  status: WorkStatus;
  startedOn: string | null;
  completedOn: string | null;
  scale: string | null;
  clientType: ClientType | null;
  summary: string | null;
  isFeatured: boolean;
  isPublished: boolean;
  isDemo: boolean;
  isSeed: boolean;
  sortOrder: number;
  thumbUrl: string | null;
};

export type AdminWorkImage = {
  id: number;
  url: string;
  thumbUrl: string;
  sortOrder: number;
  bucket: Bucket;
};

type ImageRow = {
  id: number;
  path: string;
  thumb_path: string;
  sort_order: number;
  storage_bucket: Bucket;
};

type WorkRow = {
  id: number;
  category_slug: string;
  title: string | null;
  region_code: string | null;
  regions: { sido: string; name: string } | null;
  status: WorkStatus;
  started_on: string | null;
  completed_on: string | null;
  scale: string | null;
  client_type: ClientType | null;
  summary: string | null;
  is_featured: boolean;
  is_published: boolean;
  is_demo: boolean;
  is_seed: boolean;
  sort_order: number;
  categories: { label: string } | null;
  work_images: ImageRow[];
};

const SELECT =
  "id, category_slug, title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured, " +
  "is_published, is_demo, is_seed, sort_order, categories(label), regions(sido, name),  work_images(id, path, thumb_path, sort_order, storage_bucket)";

const byOrder = (a: ImageRow, b: ImageRow) =>
  a.sort_order - b.sort_order || a.id - b.id;

/** Public URLs for `portfolio`; one signed-URL request for all `portfolio-demo` paths. */
async function resolveUrls(
  supabase: SupabaseClient,
  images: ImageRow[],
): Promise<(p: ImageRow, thumb: boolean) => string> {
  const signed = new Map<string, string>();
  const demoPaths = images
    .filter((i) => i.storage_bucket === "portfolio-demo")
    .flatMap((i) => [i.path, i.thumb_path]);
  if (demoPaths.length > 0) {
    const { data, error } = await supabase.storage
      .from("portfolio-demo")
      .createSignedUrls(demoPaths, 3600);
    if (error) throw new Error(`sign urls: ${error.message}`);
    for (const row of data ?? [])
      if (row.path && row.signedUrl) signed.set(row.path, row.signedUrl);
  }
  return (img, thumb) => {
    const path = thumb ? img.thumb_path : img.path;
    if (img.storage_bucket === "portfolio-demo") return signed.get(path) ?? "";
    return supabase.storage.from("portfolio").getPublicUrl(path).data.publicUrl;
  };
}

function toAdminWork(
  row: WorkRow,
  urlOf: (i: ImageRow, thumb: boolean) => string,
): AdminWork {
  const first = [...row.work_images].sort(byOrder)[0];
  return {
    id: row.id,
    title: row.title,
    categorySlug: row.category_slug,
    categoryLabel: row.categories?.label ?? "",
    regionCode: row.region_code,
    regionName: row.regions ? `${row.regions.sido} ${row.regions.name}` : null,
    status: row.status,
    startedOn: row.started_on,
    completedOn: row.completed_on,
    scale: row.scale,
    clientType: row.client_type,
    summary: row.summary,
    isFeatured: row.is_featured,
    isPublished: row.is_published,
    isDemo: row.is_demo,
    isSeed: row.is_seed,
    sortOrder: row.sort_order,
    thumbUrl: first ? urlOf(first, true) : null,
  };
}

export async function listAdminWorks(
  supabase: SupabaseClient,
  opts: { category?: string },
): Promise<AdminWork[]> {
  let query = supabase
    .from("works")
    .select(SELECT)
    .order("is_demo", { ascending: false })
    .order("sort_order")
    .order("id", { ascending: false });
  if (opts.category) query = query.eq("category_slug", opts.category);
  const { data, error } = await query;
  if (error) throw new Error(`list works: ${error.message}`);
  const rows = (data ?? []) as unknown as WorkRow[];
  const urlOf = await resolveUrls(
    supabase,
    rows.flatMap((r) => {
      const first = [...r.work_images].sort(byOrder)[0];
      return first ? [first] : [];
    }),
  );
  return rows.map((r) => toAdminWork(r, urlOf));
}

export async function getAdminWork(
  supabase: SupabaseClient,
  id: number,
): Promise<(AdminWork & { images: AdminWorkImage[] }) | null> {
  const { data, error } = await supabase
    .from("works")
    .select(SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`work: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as WorkRow;
  const images = [...row.work_images].sort(byOrder);
  const urlOf = await resolveUrls(supabase, images);
  return {
    ...toAdminWork(row, urlOf),
    images: images.map((i) => ({
      id: i.id,
      url: urlOf(i, false),
      thumbUrl: urlOf(i, true),
      sortOrder: i.sort_order,
      bucket: i.storage_bucket,
    })),
  };
}
