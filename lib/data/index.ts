import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { fetchCategories, fetchFaqs, fetchRegions, fetchSiteStats, fetchWorks, type Fetched } from "./queries";
import { TAGS } from "./types";

export type { Category, ClientType, Faq, Region, SiteStat, Work, WorkStatus } from "./types";
export { TAGS } from "./types";

/**
 * Real data is cached until an admin mutation calls updateTag ("max").
 * A failed fetch still renders (empty sections) but is cached only for
 * minutes, so a Supabase hiccup during a build or cold start heals itself.
 */
function keep<T>({ data, ok }: Fetched<T>): T[] {
  if (ok) cacheLife("max");
  else cacheLife("minutes");
  return data;
}

export async function getCategories() {
  "use cache";
  cacheTag(TAGS.categories);
  return keep(await fetchCategories(createPublicClient()));
}

export async function getWorks() {
  "use cache";
  cacheTag(TAGS.works);
  return keep(await fetchWorks(createPublicClient()));
}

export async function getFaqs() {
  "use cache";
  cacheTag(TAGS.faqs);
  return keep(await fetchFaqs(createPublicClient()));
}

export async function getSiteStats() {
  "use cache";
  cacheTag(TAGS.siteStats);
  return keep(await fetchSiteStats(createPublicClient()));
}

export async function getRegions() {
  "use cache";
  cacheTag(TAGS.regions);
  return keep(await fetchRegions(createPublicClient()));
}
