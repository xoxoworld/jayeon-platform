import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/data", () => ({ getWorks: async () => [{ id: 5 }, { id: 12 }] }));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/siteUrl";

const ROUTES = [
  "/",
  "/company",
  "/company/location",
  "/business",
  "/portfolio",
  "/guide",
  "/contact",
  "/contact/visit",
  "/contact/faq",
];

describe("robots", () => {
  it("allows the site, blocks admin and api, and points at the sitemap", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(["/admin", "/api"]);
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});

describe("sitemap", () => {
  it("lists the 9 public routes, then each public work, under SITE_URL", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual([
      ...ROUTES.map((p) => (p === "/" ? SITE_URL : `${SITE_URL}${p}`)),
      `${SITE_URL}/portfolio/5`,
      `${SITE_URL}/portfolio/12`,
    ]);
  });
});
