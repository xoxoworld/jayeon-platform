import type { MetadataRoute } from "next";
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

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((path) => ({ url: path === "/" ? SITE_URL : `${SITE_URL}${path}` }));
}
