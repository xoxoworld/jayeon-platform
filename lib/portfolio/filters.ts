import type { Work, WorkStatus } from "@/lib/data/types";
import { workTitle } from "./format";

export type PortfolioFilters = {
  cat: string | "all";
  q: string;
  year: number | null;
  status: WorkStatus | "all";
  view: "list" | "map";
};

export const DEFAULT_FILTERS: PortfolioFilters = { cat: "all", q: "", year: null, status: "all", view: "list" };

const MAX_Q = 50;

export function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, "");
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseFilters(
  sp: Record<string, string | string[] | undefined>,
  ctx: { categories: string[]; years: number[] },
): PortfolioFilters {
  const cat = first(sp.cat);
  const status = first(sp.status);
  const view = first(sp.view);
  const yearRaw = first(sp.year);
  const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
  return {
    cat: cat && ctx.categories.includes(cat) ? cat : "all",
    q: (first(sp.q) ?? "").trim().slice(0, MAX_Q),
    year: year !== null && ctx.years.includes(year) ? year : null,
    status: status === "in_progress" || status === "completed" ? status : "all",
    view: view === "map" ? "map" : "list",
  };
}

export function toSearch(f: PortfolioFilters): string {
  const p = new URLSearchParams();
  if (f.cat !== "all") p.set("cat", f.cat);
  if (f.q) p.set("q", f.q);
  if (f.year !== null) p.set("year", String(f.year));
  if (f.status !== "all") p.set("status", f.status);
  if (f.view !== "list") p.set("view", f.view);
  const s = p.toString();
  return s ? `?${s}` : "";
}

const yearOf = (w: Work) => (w.completedOn ? Number(w.completedOn.slice(0, 4)) : null);

export function applyFilters(works: Work[], f: PortfolioFilters): Work[] {
  const needle = normalize(f.q);
  return works.filter((w) => {
    if (f.cat !== "all" && w.category !== f.cat) return false;
    if (f.status !== "all" && w.status !== f.status) return false;
    if (f.year !== null && yearOf(w) !== f.year) return false;
    if (!needle) return true;
    return [workTitle(w), w.region?.name, w.summary, w.categoryLabel].some(
      (field) => field != null && normalize(field).includes(needle),
    );
  });
}

export function workYears(works: Work[]): number[] {
  const years = new Set<number>();
  for (const w of works) {
    const y = yearOf(w);
    if (y !== null) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}
