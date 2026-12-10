import type { WorkDetail } from "./workDetails";

export type LegacyWork = { id: number; cat: string };

export type WorkSeedRow = {
  legacy_id: number;
  category_slug: string;
  sort_order: number;
  cover_path: string | null;
  is_published: true;
  is_seed: true;
  title: string | null;
  region_code: string | null;
  status: WorkDetail["status"];
  started_on: string | null;
  completed_on: string | null;
  scale: string | null;
  client_type: WorkDetail["client_type"] | null;
  summary: string | null;
  is_featured: boolean;
};

export type WorkImageSeedRow = {
  legacy_id: number;
  path: string;
  thumb_path: string;
  sort_order: 0;
};

export const workImagePath = (legacyId: number) => `works/${legacyId}.webp`;
export const workThumbPath = (legacyId: number) => `works/${legacyId}_s.webp`;

type DetailFields = Omit<WorkSeedRow, "legacy_id" | "category_slug" | "sort_order" | "cover_path" | "is_published" | "is_seed">;

const NO_DETAIL: DetailFields = {
  title: null,
  region_code: null,
  status: "completed",
  started_on: null,
  completed_on: null,
  scale: null,
  client_type: null,
  summary: null,
  is_featured: false,
};

const detailFields = (d: WorkDetail): DetailFields => ({
  title: d.title,
  region_code: d.region_code,
  status: d.status,
  started_on: d.started_on,
  completed_on: d.completed_on,
  scale: d.scale,
  client_type: d.client_type,
  summary: d.summary,
  is_featured: d.is_featured,
});

/**
 * Maps the original site's WORKS list (newest first) to seed rows, merging the
 * demo details for each legacy_id (works without details get the defaults).
 */
export function mapWorks(
  entries: LegacyWork[],
  categories: string[],
  details: WorkDetail[] = [],
): { rows: WorkSeedRow[]; images: WorkImageSeedRow[] } {
  const known = new Set(categories);
  const listed = new Set(entries.map((e) => e.id));
  const detailOf = new Map<number, WorkDetail>();
  for (const d of details) {
    if (!listed.has(d.legacy_id)) throw new Error(`Work detail ${d.legacy_id} has no matching seed work`);
    detailOf.set(d.legacy_id, d);
  }

  const rows: WorkSeedRow[] = [];
  const images: WorkImageSeedRow[] = [];
  entries.forEach((entry, index) => {
    if (!known.has(entry.cat)) {
      throw new Error(`Work ${entry.id} has unknown category "${entry.cat}"`);
    }
    const detail = detailOf.get(entry.id);
    rows.push({
      legacy_id: entry.id,
      category_slug: entry.cat,
      sort_order: index,
      cover_path: null,
      is_published: true,
      is_seed: true,
      ...(detail ? detailFields(detail) : NO_DETAIL),
    });
    images.push({
      legacy_id: entry.id,
      path: workImagePath(entry.id),
      thumb_path: workThumbPath(entry.id),
      sort_order: 0,
    });
  });
  return { rows, images };
}
