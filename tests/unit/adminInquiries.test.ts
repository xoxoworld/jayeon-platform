import { describe, expect, it } from "vitest";
import { bucketDaily, buildSearchOr, parseListParams } from "@/lib/admin/inquiries";

describe("parseListParams", () => {
  it("falls back to page 1 for bad page values", () => {
    expect(parseListParams({ page: "abc" }).page).toBe(1);
    expect(parseListParams({ page: "-1" }).page).toBe(1);
    expect(parseListParams({ page: "0" }).page).toBe(1);
    expect(parseListParams({ page: "3" }).page).toBe(3);
    expect(parseListParams({ page: ["2", "5"] }).page).toBe(2);
  });

  it("ignores unknown status and category values", () => {
    expect(parseListParams({ status: "deleted", category: "space" })).toMatchObject({ status: null, category: null });
    expect(parseListParams({ status: "consulting", category: "floor" })).toMatchObject({
      status: "consulting",
      category: "floor",
    });
  });

  it("trims q and truncates it to 50 chars", () => {
    expect(parseListParams({ q: "  김  " }).q).toBe("김");
    expect(parseListParams({ q: "가".repeat(60) }).q).toHaveLength(50);
  });
});

describe("buildSearchOr", () => {
  it("strips PostgREST filter syntax characters", () => {
    const filter = buildSearchOr("a,b(c)%*\.d")!;
    const term = filter.slice("name.ilike.%".length, filter.indexOf("%,detail"));
    expect(term).not.toMatch(/[,()%*\.]/);
    expect(filter).toBe(`name.ilike.%${term}%,detail.ilike.%${term}%`);
  });

  it("returns null when nothing searchable is left", () => {
    expect(buildSearchOr("  ")).toBeNull();
    expect(buildSearchOr(",()")).toBeNull();
  });

  it("strips the ilike single-char wildcard and double quotes", () => {
    expect(buildSearchOr('a_b"c')).toBe("name.ilike.%a b c%,detail.ilike.%a b c%");
  });

  it("keeps Korean text", () => {
    expect(buildSearchOr("창고")).toBe("name.ilike.%창고%,detail.ilike.%창고%");
  });
});

describe("bucketDaily", () => {
  const now = new Date("2026-12-07T03:00:00Z"); // 12:00 KST, Dec 7

  it("returns 7 KST days ending today, oldest first, including empty days", () => {
    const days = bucketDaily([], now);
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
    ]);
    expect(days.every((d) => d.count === 0)).toBe(true);
  });

  it("buckets by KST date, not UTC", () => {
    const rows = [
      { created_at: "2026-12-06T15:30:00Z" }, // 00:30 KST Dec 7
      { created_at: "2026-12-06T14:30:00Z" }, // 23:30 KST Dec 6
    ];
    const days = Object.fromEntries(bucketDaily(rows, now).map((d) => [d.date, d.count]));
    expect(days["2026-12-07"]).toBe(1);
    expect(days["2026-12-06"]).toBe(1);
  });
});
