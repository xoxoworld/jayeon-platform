import { z } from "zod";

/**
 * Demo details for seed works (supabase/seed/work-details.json), keyed by legacy_id.
 * Used by the seed script (mapWorks) and, through buildWorkDetailsSql, by the
 * generated migration that fills the same values into production seed rows.
 */
export type WorkDetail = {
  legacy_id: number;
  title: string;
  region_code: string;
  status: "in_progress" | "completed";
  started_on: string;
  completed_on: string | null;
  scale: string;
  client_type: "individual" | "company" | "public";
  summary: string;
  is_featured: boolean;
};

/** Text that could identify a real site or client: lot numbers, phone numbers, "번지", "호수". */
const IDENTIFYING = [/\d+-\d+/, /\d{2,3}-\d{3,4}-\d{4}/, /번지/, /호수/];
const notIdentifying = (s: string) => !IDENTIFYING.some((re) => re.test(s));

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "날짜는 YYYY-MM-DD 형식")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "없는 날짜");

const safeText = (max: number) =>
  z.string().trim().min(1).max(max).refine(notIdentifying, "주소 · 전화번호 같은 식별 정보는 넣을 수 없습니다");

export const workDetailSchema = z
  .object({
    legacy_id: z.number().int().positive(),
    title: safeText(80),
    region_code: z.string().regex(/^(seoul|gg|ic)-[a-z]+$/),
    status: z.enum(["in_progress", "completed"]),
    started_on: isoDate,
    completed_on: isoDate.nullable(),
    scale: z.string().trim().min(1).max(40),
    client_type: z.enum(["individual", "company", "public"]),
    summary: safeText(300),
    is_featured: z.boolean(),
  })
  .strict()
  .refine((d) => (d.status === "in_progress") === (d.completed_on === null), {
    message: "진행중이면 준공일이 없고, 준공이면 준공일이 있어야 합니다",
    path: ["completed_on"],
  })
  .refine((d) => d.completed_on === null || d.started_on <= d.completed_on, {
    message: "착공일은 준공일보다 늦을 수 없습니다",
    path: ["started_on"],
  });

/** Validates work-details.json; throws on any invalid row or a duplicate legacy_id. */
export function parseWorkDetails(raw: unknown): WorkDetail[] {
  const details: WorkDetail[] = z.array(workDetailSchema).parse(raw);
  const seen = new Set<number>();
  for (const d of details) {
    if (seen.has(d.legacy_id)) throw new Error(`Duplicate work detail for legacy_id ${d.legacy_id}`);
    seen.add(d.legacy_id);
  }
  return details;
}

const text = (s: string) => `'${s.replaceAll("'", "''")}'`;
const date = (s: string | null) => (s === null ? "null::date" : `${text(s)}::date`);

const HEADER = [
  "-- 생성 파일 — npx tsx scripts/gen-work-details-sql.ts로만 수정",
  "-- Source: supabase/seed/work-details.json. Fills demo details into existing seed works",
  "-- (matched by legacy_id) without overwriting values an admin already set.",
  "-- started_on, completed_on and status are filled together, and only while the row still",
  "-- has no dates and the default status; otherwise all three stay as they are, so the",
  "-- dates can never end up out of order (works_dates_order).",
  "",
].join("\n");

/** The seed row's dates and status are still untouched (no dates, default status). */
const UNTOUCHED = "w.started_on is null and w.completed_on is null and w.status = 'completed'";

/** SQL for the production fill migration. Deterministic: rows are sorted by legacy_id. */
export function buildWorkDetailsSql(details: WorkDetail[]): string {
  if (details.length === 0) return `${HEADER}-- No work details: nothing to update.\n`;
  const values = [...details]
    .sort((a, b) => a.legacy_id - b.legacy_id)
    .map(
      (d) =>
        `  (${d.legacy_id}, ${text(d.title)}, ${text(d.region_code)}, ${text(d.status)}, ${date(d.started_on)}, ` +
        `${date(d.completed_on)}, ${text(d.scale)}, ${text(d.client_type)}, ${text(d.summary)}, ${d.is_featured})`,
    )
    .join(",\n");
  return `${HEADER}update public.works w set
  title = coalesce(w.title, d.title),
  region_code = coalesce(w.region_code, d.region_code),
  started_on = case when ${UNTOUCHED} then d.started_on else w.started_on end,
  completed_on = case when ${UNTOUCHED} then d.completed_on else w.completed_on end,
  status = case when ${UNTOUCHED} then d.status else w.status end,
  scale = coalesce(w.scale, d.scale), client_type = coalesce(w.client_type, d.client_type),
  summary = coalesce(w.summary, d.summary),
  is_featured = w.is_featured or d.is_featured
from (values
${values}
) as d(legacy_id, title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured)
where w.legacy_id = d.legacy_id and w.is_seed;
`;
}
