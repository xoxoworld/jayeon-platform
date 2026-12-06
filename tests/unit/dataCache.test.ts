import { beforeEach, describe, expect, it, vi } from "vitest";

const cacheLife = vi.fn();
const cacheTag = vi.fn();
vi.mock("next/cache", () => ({ cacheLife: (p: string) => cacheLife(p), cacheTag: (t: string) => cacheTag(t) }));
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }));

const result = { data: [] as unknown[], ok: true };
vi.mock("@/lib/data/queries", () => {
  const f = async () => result;
  return { fetchWorks: f, fetchCategories: f, fetchFaqs: f, fetchSiteStats: f };
});

import { getCategories, getFaqs, getSiteStats, getWorks } from "@/lib/data";

const getters = { getWorks, getCategories, getFaqs, getSiteStats };

describe("cached getters", () => {
  beforeEach(() => cacheLife.mockClear());

  it.each(Object.entries(getters))("%s caches a failed fetch only briefly", async (_, get) => {
    Object.assign(result, { data: [], ok: false });
    expect(await get()).toEqual([]);
    expect(cacheLife).toHaveBeenLastCalledWith("minutes");
    expect(cacheLife).not.toHaveBeenCalledWith("max");
  });

  it.each(Object.entries(getters))("%s caches a successful fetch with max", async (_, get) => {
    Object.assign(result, { data: [{ id: 1 }], ok: true });
    expect(await get()).toEqual([{ id: 1 }]);
    expect(cacheLife).toHaveBeenLastCalledWith("max");
  });
});
