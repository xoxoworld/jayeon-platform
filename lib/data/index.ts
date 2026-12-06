import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { fetchCategories, fetchFaqs, fetchSiteStats, fetchWorks } from "./queries";
import { TAGS } from "./types";

export type { Category, Faq, SiteStat, Work } from "./types";
export { TAGS } from "./types";

export async function getCategories() {
  "use cache";
  cacheLife("max");
  cacheTag(TAGS.categories);
  return fetchCategories(createPublicClient());
}

export async function getWorks() {
  "use cache";
  cacheLife("max");
  cacheTag(TAGS.works);
  return fetchWorks(createPublicClient());
}

export async function getFaqs() {
  "use cache";
  cacheLife("max");
  cacheTag(TAGS.faqs);
  return fetchFaqs(createPublicClient());
}

export async function getSiteStats() {
  "use cache";
  cacheLife("max");
  cacheTag(TAGS.siteStats);
  return fetchSiteStats(createPublicClient());
}
