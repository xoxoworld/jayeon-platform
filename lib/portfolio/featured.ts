import type { Work } from "@/lib/data/types";

/** Featured works in list order; the first `fallback` works when none are featured. */
export function featuredWorks(works: Work[], fallback = 8): Work[] {
  const featured = works.filter((w) => w.isFeatured);
  return featured.length > 0 ? featured : works.slice(0, fallback);
}
