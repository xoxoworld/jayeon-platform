import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CATEGORY_CODES,
  STATUS_CODES,
  type CategoryCode,
  type InquiryStatus,
} from "@/lib/inquiries/constants";

export const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type InquiryRow = {
  id: string;
  name: string;
  phone: string;
  category: string | null;
  area: string | null;
  status: InquiryStatus;
  created_at: string;
  assignee: { name: string } | null;
};

export type ListParams = { status: InquiryStatus | null; category: CategoryCode | null; q: string; page: number };

type SearchParams = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** URL query → safe list params. Unknown values are dropped, never passed to the DB. */
export function parseListParams(sp: SearchParams): ListParams {
  const status = first(sp.status);
  const category = first(sp.category);
  const page = Number.parseInt(first(sp.page), 10);
  return {
    status: (STATUS_CODES as readonly string[]).includes(status) ? (status as InquiryStatus) : null,
    category: (CATEGORY_CODES as readonly string[]).includes(category) ? (category as CategoryCode) : null,
    q: first(sp.q).trim().slice(0, 50),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/**
 * PostgREST `or=` filter for name/detail search. Characters that are filter
 * syntax (`,` `(` `)` `.` `\`) or ilike wildcards (`%` `*`) are replaced by
 * spaces, so user input can neither break the filter nor widen the match.
 */
export function buildSearchOr(q: string): string | null {
  const term = q.replace(/[,()%*\\.]/g, " ").replace(/\s+/g, " ").trim();
  return term ? `name.ilike.%${term}%,detail.ilike.%${term}%` : null;
}

const SELECT = "id, name, phone, category, area, status, created_at, assignee:profiles!inquiries_assignee_id_fkey(name)";

export async function listInquiries(
  supabase: SupabaseClient,
  params: ListParams,
): Promise<{ rows: InquiryRow[]; total: number; page: number; pageCount: number }> {
  const run = async (page: number) => {
    let query = supabase
      .from("inquiries")
      .select(SELECT, { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (params.status) query = query.eq("status", params.status);
    if (params.category) query = query.eq("category", params.category);
    const or = buildSearchOr(params.q);
    if (or) query = query.or(or);
    return query;
  };

  let page = params.page;
  let { data, count, error } = await run(page);
  if (error?.code === "PGRST103") {
    // Range not satisfiable: the page is past the end, and no count comes back. Count from page 1.
    ({ data, count, error } = await run(1));
    page = Number.POSITIVE_INFINITY;
  }
  const total = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Out-of-range page: show the last page instead.
  if (page > pageCount) {
    page = pageCount;
    ({ data, error } = await run(page));
  }
  if (error) throw new Error(`list inquiries: ${error.message}`);
  return { rows: (data ?? []) as unknown as InquiryRow[], total, page, pageCount };
}

/** Seven KST calendar days ending today (oldest first), zero-filled. */
export function bucketDaily(rows: { created_at: string }[], now: Date): { date: string; count: number }[] {
  const kstDate = (t: number) => new Date(t + KST_OFFSET_MS).toISOString().slice(0, 10);
  const days = Array.from({ length: 7 }, (_, i) => ({ date: kstDate(now.getTime() - (6 - i) * DAY_MS), count: 0 }));
  const index = new Map(days.map((d, i) => [d.date, i]));
  for (const r of rows) {
    const i = index.get(kstDate(new Date(r.created_at).getTime()));
    if (i !== undefined) days[i].count++;
  }
  return days;
}

export async function getDashboard(supabase: SupabaseClient, now = new Date()) {
  const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const [counts, recentDays, recent] = await Promise.all([
    Promise.all(
      STATUS_CODES.map(async (status) => {
        const { count, error } = await supabase
          .from("inquiries")
          .select("id", { count: "exact", head: true })
          .eq("status", status);
        if (error) throw new Error(`count ${status}: ${error.message}`);
        return [status, count ?? 0] as const;
      }),
    ),
    supabase.from("inquiries").select("created_at").gte("created_at", since),
    supabase.from("inquiries").select(SELECT).order("created_at", { ascending: false }).limit(5),
  ]);
  if (recentDays.error) throw new Error(`recent days: ${recentDays.error.message}`);
  if (recent.error) throw new Error(`recent: ${recent.error.message}`);
  return {
    counts: Object.fromEntries(counts) as Record<InquiryStatus, number>,
    daily: bucketDaily(recentDays.data ?? [], now),
    recent: (recent.data ?? []) as unknown as InquiryRow[],
  };
}
