export type Category = { slug: string; label: string };

export type Work = {
  id: number;
  category: string;
  categoryLabel: string;
  title: string | null;
  coverUrl: string;
  images: { url: string; thumbUrl: string }[];
};

export type Faq = { id: number; question: string; answer: string };

export type SiteStat = { key: string; label: string; value: number; suffix: string };

/** Cache tags. Stage 2–4 admin mutations call updateTag() with these. */
export const TAGS = {
  works: "works",
  categories: "categories",
  faqs: "faqs",
  siteStats: "site-stats",
} as const;
