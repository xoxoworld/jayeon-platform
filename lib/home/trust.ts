import type { Work } from "@/lib/data/types";
import type { HistoryItem, Testimonial } from "@/lib/content/trust";
import { regionLabel } from "@/lib/portfolio/format";
import { groupByRegion } from "@/lib/portfolio/regions";

export type RegionSummary = { regionCount: number; top: { label: string; count: number }[] };

/** How many cities/districts have works, and the busiest ones. null when no work has a region. */
export function regionSummary(works: Work[], top = 5): RegionSummary | null {
  const groups = groupByRegion(works);
  if (groups.length === 0) return null;
  return {
    regionCount: groups.length,
    top: groups.slice(0, top).map((g) => ({ label: regionLabel(g.region), count: g.works.length })),
  };
}

/** The first completed work in the testimonial's category and region, or null. */
export function testimonialWork(t: Testimonial, works: Work[]): Work | null {
  return (
    works.find((w) => w.status === "completed" && w.category === t.category && w.region?.code === t.regionCode) ?? null
  );
}

const newestFirst = (a: HistoryItem, b: HistoryItem) => b.year - a.year || (b.month ?? 0) - (a.month ?? 0);

export function recentHistory(items: HistoryItem[], n = 5): HistoryItem[] {
  return [...items].sort(newestFirst).slice(0, n);
}

export function historyByYear(items: HistoryItem[]): { year: number; items: HistoryItem[] }[] {
  const groups: { year: number; items: HistoryItem[] }[] = [];
  for (const item of [...items].sort(newestFirst)) {
    const last = groups.at(-1);
    if (last?.year === item.year) last.items.push(item);
    else groups.push({ year: item.year, items: [item] });
  }
  return groups;
}
