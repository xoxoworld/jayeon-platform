import type { Region, Work } from "@/lib/data/types";

export type RegionGroup = { region: Region; works: Work[]; inProgress: number };

export function groupByRegion(works: Work[]): RegionGroup[] {
  const map = new Map<string, RegionGroup>();
  for (const w of works) {
    if (!w.region) continue;
    const g = map.get(w.region.code) ?? { region: w.region, works: [], inProgress: 0 };
    g.works.push(w);
    if (w.status === "in_progress") g.inProgress += 1;
    map.set(w.region.code, g);
  }
  return [...map.values()].sort(
    (a, b) => b.works.length - a.works.length || a.region.code.localeCompare(b.region.code),
  );
}
