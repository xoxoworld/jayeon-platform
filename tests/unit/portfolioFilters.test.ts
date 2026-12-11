import { describe, expect, it } from "vitest";
import type { Region, Work } from "@/lib/data/types";
import { DEFAULT_FILTERS, applyFilters, normalize, parseFilters, toSearch, workYears } from "@/lib/portfolio/filters";
import { groupByRegion } from "@/lib/portfolio/regions";

const suwon: Region = { code: "gg-suwon", sido: "경기", name: "수원시", lat: 37.26, lng: 127.03 };
const busan: Region = { code: "bs-haeundae", sido: "부산", name: "해운대구", lat: 35.16, lng: 129.16 };

function w(over: Partial<Work> & { id: number }): Work {
  return {
    category: "steel", categoryLabel: "철골", title: null, coverUrl: "", images: [],
    region: null, status: "completed", startedOn: null, completedOn: null,
    scale: null, clientType: null, summary: null, isFeatured: false, ...over,
  };
}

const ws: Work[] = [
  w({ id: 1, title: "PEB 창고", region: suwon, completedOn: "2023-08-10" }),
  w({ id: 2, category: "waterproof", categoryLabel: "방수 · 바닥", region: busan, completedOn: "2024-01-05", summary: "(주)하나 공장" }),
  w({ id: 3, region: suwon, status: "in_progress", startedOn: "2026-04-01" }),
  w({ id: 4 }),
];
const ctx = { categories: ["steel", "waterproof"], years: [2024, 2023] };

describe("filters", () => {
  it("matches literally, ignoring spaces and case", () => {
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: "수원 시" }).map((x) => x.id)).toEqual([1, 3]);
    expect(() => applyFilters(ws, { ...DEFAULT_FILTERS, q: "(주" })).not.toThrow();
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: "(주" }).map((x) => x.id)).toEqual([2]);
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: "peb" })).toHaveLength(1);
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: ".*" })).toHaveLength(0);
  });
  it("normalize lowercases and strips whitespace", () => expect(normalize(" A b\tC\n")).toBe("abc"));
  it("ignores bad params", () =>
    expect(parseFilters({ year: "abc", status: "foo", view: "3d", cat: "x" }, ctx)).toEqual(DEFAULT_FILTERS));
  it("parses valid params, trims and caps q", () => {
    const f = parseFilters({ cat: "steel", q: `  ${"a".repeat(80)} `, year: "2023", status: "completed", view: "map" }, ctx);
    expect(f).toEqual({ cat: "steel", q: "a".repeat(50), year: 2023, status: "completed", view: "map" });
    expect(parseFilters({ q: ["x", "y"] }, ctx).q).toBe("x");
  });
  it("in_progress + year gives 0", () =>
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, status: "in_progress", year: 2024 })).toEqual([]));
  it("year matches completedOn only", () =>
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, year: 2024 }).map((x) => x.id)).toEqual([2]));
  it("view does not affect results", () =>
    expect(applyFilters(ws, { ...DEFAULT_FILTERS, view: "map" })).toEqual(ws));
  it("toSearch round-trips and omits defaults", () => {
    expect(toSearch(DEFAULT_FILTERS)).toBe("");
    const f = { cat: "steel", q: "수원", year: 2023, status: "completed" as const, view: "map" as const };
    const s = toSearch(f);
    expect(s).toBe("?cat=steel&q=%EC%88%98%EC%9B%90&year=2023&status=completed&view=map");
    expect(parseFilters(Object.fromEntries(new URLSearchParams(s)), ctx)).toEqual(f);
  });
  it("workYears is desc and unique", () => expect(workYears(ws)).toEqual([2024, 2023]));
});

describe("groupByRegion", () => {
  it("skips works without region and counts in_progress", () => {
    const g = groupByRegion(ws);
    expect(g.map((x) => x.region.code)).toEqual(["gg-suwon", "bs-haeundae"]);
    expect(g[0]).toMatchObject({ inProgress: 1 });
    expect(g[0].works).toHaveLength(2);
  });
});
