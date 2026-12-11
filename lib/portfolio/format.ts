import type { ClientType, Region, Work, WorkStatus } from "@/lib/data/types";

export const CLIENT_LABEL: Record<ClientType, string> = { individual: "개인", company: "법인", public: "공공" };
export const STATUS_LABEL: Record<WorkStatus, string> = { in_progress: "진행중", completed: "준공" };

export function workTitle(w: Pick<Work, "id" | "title" | "categoryLabel">): string {
  return w.title ?? `${w.categoryLabel} 시공 사례 #${w.id}`;
}

const ym = (d: string) => d.slice(0, 7).replace("-", ".");

export function formatPeriod(w: Pick<Work, "status" | "startedOn" | "completedOn">): string | null {
  if (w.status === "in_progress") return w.startedOn ? `${ym(w.startedOn)} ~ 진행중` : "진행중";
  if (w.startedOn && w.completedOn) return `${ym(w.startedOn)} ~ ${ym(w.completedOn)}`;
  if (w.completedOn) return ym(w.completedOn);
  if (w.startedOn) return `${ym(w.startedOn)} ~`;
  return null;
}

export function regionLabel(r: Region): string {
  return `${r.sido} ${r.name}`;
}

/** Previous/next work within the same category, following the given list order. */
export function neighbors(works: Work[], id: number): { prev: Work | null; next: Work | null } {
  const current = works.find((w) => w.id === id);
  if (!current) return { prev: null, next: null };
  const same = works.filter((w) => w.category === current.category);
  const i = same.findIndex((w) => w.id === id);
  return { prev: same[i - 1] ?? null, next: same[i + 1] ?? null };
}
