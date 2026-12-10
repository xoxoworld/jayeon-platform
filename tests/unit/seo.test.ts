import { describe, expect, it } from "vitest";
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
  it("lists exactly the 9 public routes under SITE_URL", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual(ROUTES.map((p) => (p === "/" ? SITE_URL : `${SITE_URL}${p}`)));
  });
});
