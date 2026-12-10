import type { MetadataRoute } from "next";
import { getWorks } from "@/lib/data";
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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const works = await getWorks();
  return [
    ...ROUTES.map((path) => ({ url: path === "/" ? SITE_URL : `${SITE_URL}${path}` })),
    ...works.map((w) => ({ url: `${SITE_URL}/portfolio/${w.id}` })),
  ];
}
