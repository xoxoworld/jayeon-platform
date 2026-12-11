import { describe, expect, it } from "vitest";
import { featuredWorks } from "@/lib/portfolio/featured";
import type { Work } from "@/lib/data/types";

const w = (id: number, isFeatured: boolean) => ({ id, isFeatured }) as Work;

describe("featuredWorks", () => {
  it("returns only featured works in list order", () => {
    const list = [w(1, false), w(2, true), w(3, false), w(4, true)];
    expect(featuredWorks(list).map((x) => x.id)).toEqual([2, 4]);
  });
  it("falls back to the first 8 when none are featured", () => {
    const list = Array.from({ length: 12 }, (_, i) => w(i + 1, false));
    expect(featuredWorks(list).map((x) => x.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it("honours a custom fallback and empty input", () => {
    expect(featuredWorks([w(1, false), w(2, false)], 1).map((x) => x.id)).toEqual([1]);
    expect(featuredWorks([])).toEqual([]);
  });
});
