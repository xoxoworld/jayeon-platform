export type LegacyWork = { id: number; cat: string };

export type WorkSeedRow = {
  legacy_id: number;
  category_slug: string;
  sort_order: number;
  cover_path: string;
  is_published: true;
  is_seed: true;
};

export type WorkImageSeedRow = {
  legacy_id: number;
  path: string;
  thumb_path: string;
  sort_order: 0;
};

export const workImagePath = (legacyId: number) => `works/${legacyId}.webp`;
export const workThumbPath = (legacyId: number) => `works/${legacyId}_s.webp`;

/** Maps the original site's WORKS list (newest first) to seed rows. */
export function mapWorks(
  entries: LegacyWork[],
  categories: string[],
): { rows: WorkSeedRow[]; images: WorkImageSeedRow[] } {
  const known = new Set(categories);
  const rows: WorkSeedRow[] = [];
  const images: WorkImageSeedRow[] = [];
  entries.forEach((entry, index) => {
    if (!known.has(entry.cat)) {
      throw new Error(`Work ${entry.id} has unknown category "${entry.cat}"`);
    }
    rows.push({
      legacy_id: entry.id,
      category_slug: entry.cat,
      sort_order: index,
      cover_path: workImagePath(entry.id),
      is_published: true,
      is_seed: true,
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
