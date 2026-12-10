/** Absolute site origin for metadata, robots and sitemap (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://jayeon-platform.vercel.app").replace(/\/$/, "");
