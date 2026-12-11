import { describe, expect, it } from "vitest";
import { mapWorks } from "@/lib/seed/mapWorks";
import type { WorkDetail } from "@/lib/seed/workDetails";

const CATS = ["steel", "residence", "commercial", "civil", "floor"];

describe("mapWorks", () => {
  it("keeps input order as sort_order", () => {
    const { rows } = mapWorks(
      [
        { id: 3, cat: "civil" },
        { id: 1, cat: "steel" },
        { id: 2, cat: "floor" },
      ],
      CATS,
    );
    expect(rows.map((r) => [r.legacy_id, r.sort_order])).toEqual([
      [3, 0],
      [1, 1],
      [2, 2],
    ]);
  });

  it("derives storage paths from the legacy id", () => {
    const { rows, images } = mapWorks([{ id: 5878, cat: "residence" }], CATS);
    expect(rows[0]).toMatchObject({
      legacy_id: 5878,
      category_slug: "residence",
      cover_path: null,
      is_published: true,
      is_seed: true,
    });
    expect(images[0]).toEqual({
      legacy_id: 5878,
      path: "works/5878.webp",
      thumb_path: "works/5878_s.webp",
      sort_order: 0,
    });
  });

  it("leaves cover_path null for every row so the first image is the cover", () => {
    const { rows } = mapWorks(
      [
        { id: 1, cat: "steel" },
        { id: 2, cat: "civil" },
      ],
      CATS,
    );
    expect(rows.every((r) => r.cover_path === null)).toBe(true);
  });

  it("rejects an unknown category, naming the work", () => {
    expect(() => mapWorks([{ id: 42, cat: "xyz" }], CATS)).toThrow(/42/);
  });

  describe("details", () => {
    const detail: WorkDetail = {
      legacy_id: 2,
      title: "수원시 단독주택 기초 공사",
      region_code: "gg-suwon",
      status: "in_progress",
      started_on: "2026-03-02",
      completed_on: null,
      scale: "연면적 180㎡",
      client_type: "individual",
      summary: "단독주택 기초 콘크리트 공사입니다.",
      is_featured: true,
    };
    const entries = [
      { id: 1, cat: "steel" },
      { id: 2, cat: "civil" },
    ];

    it("merges details into the matching row", () => {
      const { rows } = mapWorks(entries, CATS, [detail]);
      expect(rows[1]).toEqual({
        ...detail,
        category_slug: "civil",
        sort_order: 1,
        cover_path: null,
        is_published: true,
        is_seed: true,
      });
    });

    it("rows without details are completed with every other detail null", () => {
      const { rows } = mapWorks(entries, CATS, [detail]);
      expect(rows[0]).toMatchObject({
        status: "completed",
        title: null,
        region_code: null,
        started_on: null,
        completed_on: null,
        scale: null,
        client_type: null,
        summary: null,
        is_featured: false,
      });
      expect(mapWorks(entries, CATS).rows.every((r) => r.status === "completed" && r.title === null)).toBe(true);
    });

    it("rejects details for a legacy_id that is not in the seed list", () => {
      expect(() => mapWorks(entries, CATS, [{ ...detail, legacy_id: 777 }])).toThrow(/777/);
    });
  });
});
