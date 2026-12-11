import { log } from "@/lib/log";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category, ClientType, Faq, Region, SiteStat, Work, WorkStatus } from "./types";

const BUCKET = "portfolio";

/** A query result plus whether it actually reached the database. */
export type Fetched<T> = { data: T[]; ok: boolean };

/**
 * Uncached queries. Public pages must keep rendering when Supabase fails,
 * so every query logs the error and returns an empty list — flagged ok:false
 * so the cached getters don't keep that empty list for long.
 */
async function safe<T>(what: string, run: () => Promise<{ data: T[] | null; error: unknown }>): Promise<Fetched<T>> {
  try {
    const { data, error } = await run();
    if (error) throw error;
    return { data: data ?? [], ok: true };
  } catch (error) {
    log.error("data query failed", { what, err: error });
    return { data: [], ok: false };
  }
}

export function fetchCategories(client: SupabaseClient): Promise<Fetched<Category>> {
  return safe("categories", async () =>
    client.from("categories").select("slug, label").order("sort_order"),
  );
}

export function fetchRegions(client: SupabaseClient): Promise<Fetched<Region>> {
  return safe<Region>("regions", async () =>
    client.from("regions").select("code, sido, name, lat, lng").order("sort_order"),
  ).then(({ data, ok }) => ({
    data: data.map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) })),
    ok,
  }));
}

type WorkRow = {
  id: number;
  category_slug: string;
  title: string | null;
  cover_path: string | null;
  region_code: string | null;
  status: WorkStatus;
  started_on: string | null;
  completed_on: string | null;
  scale: string | null;
  client_type: ClientType | null;
  summary: string | null;
  is_featured: boolean;
  regions: Region | null;
  categories: { label: string } | null;
  work_images: { path: string; thumb_path: string; sort_order: number }[];
};

export async function fetchWorks(client: SupabaseClient): Promise<Fetched<Work>> {
  const { data: rows, ok } = await safe<WorkRow>("works", async () =>
    client
      .from("works")
      .select(
        "id, category_slug, title, cover_path, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured, " +
          "categories(label), regions(code, sido, name, lat, lng), work_images(path, thumb_path, sort_order)",
      )
      .order("sort_order")
      .order("id", { ascending: false })
      .returns<WorkRow[]>(),
  );
  const url = (p: string) => client.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
  const data = rows.map((row) => {
    const images = [...row.work_images]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((img) => ({ url: url(img.path), thumbUrl: url(img.thumb_path) }));
    return {
      id: row.id,
      category: row.category_slug,
      categoryLabel: row.categories?.label ?? "",
      title: row.title,
      coverUrl: row.cover_path ? url(row.cover_path) : (images[0]?.url ?? ""),
      images,
      region: row.regions
        ? { code: row.regions.code, sido: row.regions.sido, name: row.regions.name, lat: Number(row.regions.lat), lng: Number(row.regions.lng) }
        : null,
      status: row.status,
      startedOn: row.started_on,
      completedOn: row.completed_on,
      scale: row.scale,
      clientType: row.client_type,
      summary: row.summary,
      isFeatured: row.is_featured,
    };
  });
  // A work without photos has nothing to show: keep it out of the public list.
  return { data: data.filter((w) => w.images.length > 0), ok };
}

export function fetchFaqs(client: SupabaseClient): Promise<Fetched<Faq>> {
  return safe("faqs", async () => client.from("faqs").select("id, question, answer").order("sort_order"));
}

export function fetchSiteStats(client: SupabaseClient): Promise<Fetched<SiteStat>> {
  return safe("site_stats", async () =>
    client.from("site_stats").select("key, label, value, suffix").order("sort_order"),
  );
}
