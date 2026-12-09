import { describe, expect, it } from "vitest";
import { mapWorks } from "@/lib/seed/mapWorks";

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
});
