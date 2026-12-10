import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildWorkDetailsSql, parseWorkDetails, type WorkDetail } from "@/lib/seed/workDetails";

const valid: WorkDetail = {
  legacy_id: 101,
  title: "화성시 물류창고 철골 신축",
  region_code: "gg-hwaseong",
  status: "completed",
  started_on: "2023-03-02",
  completed_on: "2023-07-28",
  scale: "연면적 1,650㎡",
  client_type: "company",
  summary: "철골 구조와 샌드위치 판넬 외장으로 지은 물류창고입니다.",
  is_featured: false,
};
const a: WorkDetail = { ...valid, legacy_id: 1 };
const b: WorkDetail = { ...valid, legacy_id: 2, title: "수원시 단독주택 기초 공사", status: "in_progress", completed_on: null };

describe("parseWorkDetails", () => {
  it("accepts valid rows", () => {
    expect(parseWorkDetails([valid, b])).toEqual([valid, b]);
  });

  it("accepts an empty list", () => {
    expect(parseWorkDetails([])).toEqual([]);
  });

  it("rejects in_progress with completed_on", () => {
    expect(() => parseWorkDetails([{ ...valid, status: "in_progress" }])).toThrow();
  });

  it("rejects completed without completed_on", () => {
    expect(() => parseWorkDetails([{ ...valid, completed_on: null }])).toThrow();
  });

  it("rejects started_on after completed_on", () => {
    expect(() => parseWorkDetails([{ ...valid, started_on: "2023-08-01" }])).toThrow();
  });

  it("rejects malformed dates", () => {
    expect(() => parseWorkDetails([{ ...valid, started_on: "2023-3-2" }])).toThrow();
    expect(() => parseWorkDetails([{ ...valid, completed_on: "2023-02-30" }])).toThrow();
  });

  it("rejects titles over 80 characters", () => {
    expect(() => parseWorkDetails([{ ...valid, title: "가".repeat(81) }])).toThrow();
    expect(parseWorkDetails([{ ...valid, title: "가".repeat(80) }])).toHaveLength(1);
  });

  it("rejects unknown region code, status and client type shapes", () => {
    expect(() => parseWorkDetails([{ ...valid, region_code: "busan-jung" }])).toThrow();
    expect(() => parseWorkDetails([{ ...valid, status: "done" }])).toThrow();
    expect(() => parseWorkDetails([{ ...valid, client_type: "person" }])).toThrow();
  });

  it("rejects address- or phone-like text in title/summary", () => {
    for (const bad of ["수원시 123-45 창고", "문의 010-1234-5678", "OO번지 주택", "302호수 리모델링"]) {
      expect(() => parseWorkDetails([{ ...valid, summary: bad }])).toThrow();
      expect(() => parseWorkDetails([{ ...valid, title: bad }])).toThrow();
    }
  });

  it("rejects duplicate legacy_id", () => {
    expect(() => parseWorkDetails([a, { ...b, legacy_id: 1 }])).toThrow(/1/);
  });

  it("rejects a non-array", () => {
    expect(() => parseWorkDetails({})).toThrow();
  });
});

describe("buildWorkDetailsSql", () => {
  it("buildWorkDetailsSql is deterministic and escapes quotes", () => {
    const sql = buildWorkDetailsSql([{ ...valid, title: "O'Brien 창고" }]);
    expect(sql).toContain("'O''Brien 창고'");
    expect(buildWorkDetailsSql([b, a])).toBe(buildWorkDetailsSql([a, b]));
  });

  it("fills only empty columns of seed rows, matched by legacy_id", () => {
    const sql = buildWorkDetailsSql([a, b]);
    expect(sql).toContain("update public.works w set");
    expect(sql).toContain("title = coalesce(w.title, d.title)");
    expect(sql).toContain("is_featured = w.is_featured or d.is_featured");
    // Dates and status are one unit: filled only while all three are untouched.
    const untouched = "w.started_on is null and w.completed_on is null and w.status = 'completed'";
    for (const col of ["started_on", "completed_on", "status"]) {
      expect(sql).toContain(`${col} = case when ${untouched} then d.${col} else w.${col} end`);
    }
    expect(sql).not.toContain("coalesce(w.started_on");
    expect(sql).not.toContain("coalesce(w.completed_on");
    expect(sql).toContain("where w.legacy_id = d.legacy_id and w.is_seed;");
    expect(sql).toContain("'2023-03-02'::date");
    // legacy_id ascending
    expect(sql.indexOf("(1, ")).toBeLessThan(sql.indexOf("(2, "));
    expect(sql).toMatch(/\(2, [^\n]*'in_progress', '2023-03-02'::date, null::date,/);
  });

  it("emits a no-op comment (not an empty values list) for no rows", () => {
    const sql = buildWorkDetailsSql([]);
    expect(sql).not.toMatch(/values\s*\(\s*\)/i);
    expect(sql).not.toContain("update public.works");
    expect(sql.trim().startsWith("--")).toBe(true);
  });
});

describe("seed files", () => {
  const root = process.cwd();
  const json = JSON.parse(readFileSync(path.join(root, "supabase/seed/work-details.json"), "utf8"));

  it("work-details.json is valid and refers to seed works", () => {
    const details = parseWorkDetails(json);
    expect(details.length).toBeGreaterThan(0);
    const legacy = new Set(
      (JSON.parse(readFileSync(path.join(root, "supabase/seed/works.json"), "utf8")) as { id: number }[]).map((w) => w.id),
    );
    for (const d of details) expect(legacy.has(d.legacy_id)).toBe(true);
  });

  it("the generated migration matches work-details.json", () => {
    // Compare without line-ending differences (git core.autocrlf may check the file out with CRLF).
    const migration = readFileSync(path.join(root, "supabase/migrations/20261213000003_seed_work_details.sql"), "utf8").replace(/\r\n/g, "\n");
    expect(migration).toBe(buildWorkDetailsSql(parseWorkDetails(json)));
  });
});

describe("demo content (all seed works)", () => {
  const root = process.cwd();
  const details = parseWorkDetails(JSON.parse(readFileSync(path.join(root, "supabase/seed/work-details.json"), "utf8")));
  const works = JSON.parse(readFileSync(path.join(root, "supabase/seed/works.json"), "utf8")) as { id: number; cat: string }[];
  const catOf = new Map(works.map((w) => [w.id, w.cat]));
  const regionCodes = new Set(
    [...readFileSync(path.join(root, "supabase/migrations/20261213000001_portfolio_details.sql"), "utf8").matchAll(/\('((?:seoul|gg|ic)-[a-z]+)',/g)].map((m) => m[1]),
  );

  it("covers every seed work exactly once", () => {
    expect(details.map((d) => d.legacy_id).sort()).toEqual(works.map((w) => w.id).sort());
  });

  it("has 5-6 in_progress works, all of them the newest legacy_ids", () => {
    const inProgress = details.filter((d) => d.status === "in_progress");
    const ids = inProgress.map((d) => d.legacy_id);
    expect(ids.length).toBeGreaterThanOrEqual(5);
    expect(ids.length).toBeLessThanOrEqual(6);
    const newest = works.map((w) => w.id).sort((x, y) => y - x).slice(0, ids.length);
    expect([...ids].sort((x, y) => y - x)).toEqual(newest);
    for (const d of inProgress) expect(d.started_on.startsWith("2026")).toBe(true);
  });

  it("has exactly 6 featured works covering every category", () => {
    const featured = details.filter((d) => d.is_featured);
    expect(featured).toHaveLength(6);
    expect(new Set(featured.map((d) => catOf.get(d.legacy_id))).size).toBe(5);
  });

  it("spreads over 12-15 existing region codes", () => {
    const used = new Set(details.map((d) => d.region_code));
    expect(used.size).toBeGreaterThanOrEqual(12);
    expect(used.size).toBeLessThanOrEqual(15);
    for (const c of used) expect(regionCodes.has(c)).toBe(true);
  });

  it("completed years span 2019-2026 and never decrease as legacy_id grows", () => {
    const done = details.filter((d) => d.status === "completed").sort((x, y) => x.legacy_id - y.legacy_id);
    const years = done.map((d) => Number(d.completed_on!.slice(0, 4)));
    expect(Math.min(...years)).toBe(2019);
    expect(Math.max(...years)).toBe(2026);
    for (let i = 1; i < years.length; i++) expect(years[i]).toBeGreaterThanOrEqual(years[i - 1]);
  });
});
