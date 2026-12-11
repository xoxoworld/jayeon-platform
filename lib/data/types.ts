export type Category = { slug: string; label: string };

export type WorkStatus = "in_progress" | "completed";
export type ClientType = "individual" | "company" | "public";
export type Region = { code: string; sido: string; name: string; lat: number; lng: number };

export type Work = {
  id: number;
  category: string;
  categoryLabel: string;
  title: string | null;
  coverUrl: string;
  images: { url: string; thumbUrl: string }[];
  region: Region | null;
  status: WorkStatus;
  startedOn: string | null;
  completedOn: string | null;
  scale: string | null;
  clientType: ClientType | null;
  summary: string | null;
  isFeatured: boolean;
};

export type Faq = { id: number; question: string; answer: string };

export type SiteStat = { key: string; label: string; value: number; suffix: string };

/** Cache tags. Stage 2–4 admin mutations call updateTag() with these. */
export const TAGS = {
  works: "works",
  categories: "categories",
  faqs: "faqs",
  siteStats: "site-stats",
  regions: "regions",
} as const;
