import { describe, expect, it } from "vitest";
import type { Region, Work } from "@/lib/data/types";
import {
  CERTIFICATIONS,
  HISTORY,
  PARTNERS,
  PROCESS_STEPS,
  STRENGTHS,
  TESTIMONIALS,
  type Testimonial,
} from "@/lib/content/trust";
import { historyByYear, recentHistory, regionSummary, testimonialWork } from "@/lib/home/trust";

const region = (code: string, name: string): Region => ({ code, sido: "경기", name, lat: 37, lng: 127 });
const siheung = region("gg-siheung", "시흥시");
const suwon = region("gg-suwon", "수원시");
const icheon = region("gg-icheon", "이천시");

function make(over: Partial<Work> & { id: number }): Work {
  return {
    category: "steel", categoryLabel: "철골", title: null, coverUrl: "", images: [],
    region: null, status: "completed", startedOn: null, completedOn: null,
    scale: null, clientType: null, summary: null, isFeatured: false, ...over,
  };
}

const works: Work[] = [
  make({ id: 1, region: siheung }),
  make({ id: 2, region: suwon }),
  make({ id: 3, region: siheung }),
  make({ id: 4, region: icheon }),
  make({ id: 5, region: suwon }),
  make({ id: 6, region: siheung }),
  make({ id: 7 }),
];

describe("regionSummary", () => {
  it("counts regions, sorts by count and keeps the top N", () => {
    expect(regionSummary(works, 2)).toEqual({
      regionCount: 3,
      top: [
        { label: "경기 시흥시", count: 3 },
        { label: "경기 수원시", count: 2 },
      ],
    });
  });

  it("keeps five regions by default", () => {
    expect(regionSummary(works)?.top).toHaveLength(3);
  });

  it("is null when no work has a region", () => {
    expect(regionSummary([make({ id: 1 })])).toBeNull();
    expect(regionSummary([])).toBeNull();
  });
});

describe("testimonialWork", () => {
  const t: Testimonial = { quote: "q", who: "시흥시 · 외벽 보수 고객", category: "residence", regionCode: "gg-siheung" };

  it("picks the first completed work in the same category and region", () => {
    const list = [
      make({ id: 10, category: "residence", region: siheung, status: "in_progress" }),
      make({ id: 11, category: "steel", region: siheung }),
      make({ id: 12, category: "residence", region: siheung }),
      make({ id: 13, category: "residence", region: siheung }),
    ];
    expect(testimonialWork(t, list)?.id).toBe(12);
  });

  it("is null when nothing matches", () => {
    expect(testimonialWork(t, [])).toBeNull();
    expect(testimonialWork(t, [make({ id: 1, category: "residence", region: suwon })])).toBeNull();
  });
});

describe("history", () => {
  const items = [
    { year: 2011, text: "a" },
    { year: 2024, month: 3, text: "b" },
    { year: 2024, month: 9, text: "c" },
    { year: 2019, text: "d" },
  ];

  it("recentHistory returns the newest n, newest first", () => {
    expect(recentHistory(items, 2).map((h) => h.text)).toEqual(["c", "b"]);
  });

  it("historyByYear groups by year, newest year first", () => {
    expect(historyByYear(items)).toEqual([
      { year: 2024, items: [{ year: 2024, month: 9, text: "c" }, { year: 2024, month: 3, text: "b" }] },
      { year: 2019, items: [{ year: 2019, text: "d" }] },
      { year: 2011, items: [{ year: 2011, text: "a" }] },
    ]);
  });
});

describe("demo trust data", () => {
  it("follows the demo rules", () => {
    expect(CERTIFICATIONS).toHaveLength(5);
    for (const c of CERTIFICATIONS) expect(c.number).toMatch(/^데모-\d{4}-\d{2}$/);
    expect(PARTNERS).toHaveLength(8);
    expect(new Set(PARTNERS.map((p) => p.name)).size).toBe(PARTNERS.length);
    expect(STRENGTHS).toHaveLength(4);
    expect(PROCESS_STEPS).toHaveLength(6);
    expect(HISTORY.length).toBeGreaterThanOrEqual(10);
    expect(Math.min(...HISTORY.map((h) => h.year))).toBe(2011);
    expect(TESTIMONIALS).toHaveLength(4);
    expect(new Set(TESTIMONIALS.map((t) => t.category)).size).toBe(4);
    for (const t of TESTIMONIALS) expect(t.who).toMatch(/ · .+고객$/);
  });
});
