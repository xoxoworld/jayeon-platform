# Public Site Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise the public site's mobile Lighthouse results (LCP, CLS, accessibility, SEO basics) without changing the design, and record before/after numbers.

**Architecture:** Mostly markup and CSS changes in `app/(site)` and `components`. Late-discovered CSS background images move to `next/image` (sub pages) or a `preload` (main hero). The hero title keeps only its slide-up motion. SEO uses Next.js metadata files (`robots.ts`, `sitemap.ts`, `opengraph-image.jpg`).

**Tech Stack:** Next.js 16 App Router, React 19, SCSS, GSAP, sharp (already a dependency), Vitest, Playwright, Lighthouse 12 (installed outside the repo).

**Spec:** `docs/superpowers/specs/2026-12-10-site-quality-design.md`

## Global Constraints

- Design stays the same; the only intended visual change is that the main hero title no longer fades from transparent.
- Admin pages are out of scope.
- Site URL: `process.env.NEXT_PUBLIC_SITE_URL ?? "https://jayeon-platform.vercel.app"`.
- robots: allow `/`, disallow `/admin` and `/api`.
- Sitemap: the 9 public routes `/`, `/company`, `/company/location`, `/business`, `/portfolio`, `/guide`, `/contact`, `/contact/visit`, `/contact/faq`.
- OG image: 1200×630 static file.
- Contrast target: WCAG AA 4.5:1.
- Lighthouse is not added to `package.json`.
- Never use `.env.local` (production) for builds or tests. E2E follows the local env export used by CI.

## Review Focus

- Reduced motion: with `prefers-reduced-motion: reduce`, the hero must stay fully visible and static.
- Sub-visual images must keep covering the same area at mobile, tablet and desktop widths (`object-fit: cover`, same position).
- Empty works list on `/portfolio` (`work__empty`) must not shift the footer either.
- When the Supabase thumbnail is missing, the main works section must still render (`thumbUrl ?? coverUrl`).
- The logo must stay sharp on 2× screens after the WebP conversion.

---

### Task 1: Measurement script

**Files:** Create `scripts/lighthouse.mjs`

- [ ] Write `scripts/lighthouse.mjs`:
  - Usage: `node scripts/lighthouse.mjs <baseUrl> [--runs 3]`.
  - Lighthouse is loaded from `LIGHTHOUSE_DIR` (`createRequire`), and Chrome comes from `CHROME_PATH`.
  - It measures the 6 spec pages (`/`, `/portfolio`, `/contact`, `/contact/faq`, `/company`, `/business`) on mobile and desktop (`--preset=desktop`).
  - For each, it prints the median of the runs for the 4 category scores, LCP, CLS and TBT as a markdown table.
- [ ] Run it against production. Expect numbers close to the spec baseline.
- [ ] Commit: `chore: Add Lighthouse measurement script`.

### Task 2: Hero LCP

**Files:** Modify `components/main/MainEffects.tsx:49` and `app/(site)/page.tsx`

- [ ] In the timeline, change `.main-visual__tit span` to `.from(..., { yPercent: 100, duration: 1, stagger: 0.15, ease: "power3.out" })`, with no `opacity`. If the span is not clipped by an `overflow: hidden` parent, add that to the line wrapper in SCSS so the slide-up still reads as a reveal.
- [ ] In the main page, call `preload("/images/portfolio/5842.webp", { as: "image", fetchPriority: "high" })` from `react-dom`. This is the first slide's background.
- [ ] Run `npm run test:unit` and `npm run typecheck`.
- [ ] Commit: `perf: Show the main hero title without a fade`.

### Task 3: Sub-visual background via next/image

**Files:**
- Create `components/common/SubVisualBg.tsx`
- Modify the 7 `sub-visual__bg` usages: `components/contact/SupportVisual.tsx`, and `app/(site)/{business,company,company/location,guide,portfolio}/page.tsx` plus any others found by grep
- Modify `styles/layout/_sub.scss`

- [ ] Create `SubVisualBg({ src }: { src: string })`. It renders `<div className="sub-visual__bg"><Image src={src} alt="" fill priority sizes="100vw" /></div>`. In SCSS, `.sub-visual__bg img { object-fit: cover; object-position: <the current background-position> }`.
- [ ] Replace each inline `style={{ backgroundImage }}` with the component.
- [ ] Unit test `tests/unit/SubVisualBg.test.tsx`: renders an img with an empty alt inside `.sub-visual__bg`.
- [ ] Compare screenshots at 390 px and 1440 px for `/company` before and after. They should look the same.
- [ ] Commit: `perf: Load sub-page visuals with next/image`.

### Task 4: Portfolio CLS and main thumbnails

**Files:** Modify `components/portfolio/PortfolioList.tsx`, the portfolio SCSS, and `app/(site)/page.tsx:179`

- [ ] Find the shifting nodes with the Lighthouse `layout-shifts` details from Task 1's output.
- [ ] Reserve space: `.work__img { aspect-ratio: <current ratio> }`. Also reserve the list area if it renders late. Target CLS < 0.1, including the empty state.
- [ ] In `page.tsx:179`, replace `<img>` with `next/image` (`fill`, `sizes` matching the card width, keep `alt=""`, keep the `thumbUrl ?? coverUrl` fallback), and give `.main-work__img` an `aspect-ratio`.
- [ ] Commit: `perf: Reserve image space on portfolio and main works`.

### Task 5: Logos and contrast

**Files:** `public/images/common/`, `components/layout/Header.tsx`, `components/layout/Footer.tsx`, the relevant SCSS

- [ ] Use sharp to create `logo-white.webp` and `logo.webp` at 2× the largest rendered width (measure in the browser), then point the 3 `<img>`s at them with explicit `width`/`height`. Delete the PNGs if nothing else references them (grep the code and the README).
- [ ] Fix the contrast for `.footer__copy`, the inactive `.work__filter` tabs, and the contact page links and `.sec-tit__desc`, with the smallest color change that reaches 4.5:1.
- [ ] Commit: `fix(a11y): Raise text contrast; serve WebP logos`.

### Task 6: SEO basics

**Files:**
- Create `app/robots.ts`, `app/sitemap.ts`, `lib/siteUrl.ts`, `app/opengraph-image.jpg` (+ `app/opengraph-image.alt.txt`)
- Modify `app/layout.tsx`, and each `app/(site)/**/page.tsx` metadata
- Tests: `tests/unit/seo.test.ts`

- [ ] Write the test first:
  - `robots().rules` disallows `/admin` and `/api`, and `sitemap` is `${SITE_URL}/sitemap.xml`;
  - `sitemap()` returns exactly the 9 routes, prefixed with `SITE_URL`.
- [ ] Run it and confirm it fails.
- [ ] Implement:
  - `lib/siteUrl.ts` exports `SITE_URL`;
  - `robots.ts` and `sitemap.ts`;
  - `metadataBase: new URL(SITE_URL)` and `openGraph: { siteName, locale: "ko_KR", type: "website" }` in the root layout;
  - a one-sentence Korean description on each public page, factual and based on the page's content.
- [ ] Make the OG image once with sharp: a cropped portfolio photo, a dark overlay and the white logo, 1200×630 JPEG under 150 KB. Commit only the image, not a script.
- [ ] Run `npm run test:unit`, `npm run typecheck` and `npm run lint`.
- [ ] Commit: `feat(seo): Add robots, sitemap, descriptions and OG image`.

### Task 7: Verify and document

- [ ] Run the full local suite: unit, integration (local Supabase) and E2E with the local env exported. The E2E layout and pages specs must stay green.
- [ ] Push and open the PR (ask the user first), then run `scripts/lighthouse.mjs` against the Vercel preview URL.
- [ ] Add a README section "성능 · 접근성 (Lighthouse)": the before table (from the spec) and the after table (medians), what changed and why, how to measure, and the date.
- [ ] Commit: `docs: Record Lighthouse before/after`.
