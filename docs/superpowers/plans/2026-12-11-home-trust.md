# 메인 신뢰 · 전환 고도화 (Stage 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 메인을 8 → 15개 섹션으로 키우고(데모 표시가 달린 신뢰 요소 + 실제 데이터 섹션), 견적문의 · 방문예약 동선과 모바일 하단 상담 바를 더한다.

**Architecture:** 신뢰 데이터는 `lib/content/trust.ts`에 코드로 고정하고, 계산(지역 요약 · 후기 → 실적 연결)은 `lib/home/trust.ts`의 순수 함수로 둔다. 새 섹션은 `components/home/*`의 서버 컴포넌트(클라이언트 JS 없음)이고, 상담 바만 현재 경로 표시를 위해 작은 클라이언트 컴포넌트다. 데이터는 기존 `getWorks()` · `getFaqs()`만 쓴다.

**Tech Stack:** Next.js 16 App Router, SCSS(`styles/`), Vitest + Testing Library(jsdom), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-home-trust-design.md`

## Global Constraints

- DB · 마이그레이션 · 새 npm 의존성 없음.
- 데모 규칙: 협력사는 가상 이름 글자만(이미지 로고 없음), 인증 번호 형식 `데모-0000-00`(정규식 `/^데모-\d{4}-\d{2}$/`), 후기에 실명 · 별점 · 날짜 없음, `who`는 "지역 · 공사 유형 고객" 형식.
- DEMO 섹션(인증 띠 · 후기 · 연혁 요약 · 협력사 띠, 회사소개의 연혁 · 인증)은 제목 옆에 `<DemoBadge />`("데모 데이터").
- 새 이미지는 `AfterLoad`/`CoverBg defer`로만. 애니메이션은 `prefers-reduced-motion: reduce`에서 정지.
- 기존 클래스(`sec-tit`, `btn`, `data-reveal`)와 `styles/abstracts` 변수 · 믹스인(`tab`, `mo`) 사용.
- 연혁 첫 해 2011(site_stats 업력 15년+와 맞춤).
- 커밋 메시지 끝에 `Co-Authored-By` · `Generated with` 줄을 넣지 않는다(사용자 규칙).

## Review Focus

1. 후기가 가리키는 실적이 없을 때(로컬 · CI DB, 실적 비공개) → 카드는 보이고 링크만 없다. (Task 1 테스트)
2. 지역이 없는 실적만 있을 때 / 실적 0개 → 시공 지역 카드가 사라지고 메인은 정상. (Task 1, Task 2 테스트)
3. FAQ 0개(Supabase 실패 시 빈 배열) → FAQ 미리보기 섹션이 렌더되지 않는다. (Task 2 테스트)
4. 모바일에서 상담 바가 푸터 마지막 줄 · 퀵 메뉴를 가림 → 가리지 않는다. (Task 3 E2E)
5. `/admin` 화면에 상담 바가 뜸 → 공개 사이트 레이아웃에만 있으므로 뜨지 않는다. (Task 3 E2E)

---

## File Structure

| 파일 | 역할 |
| --- | --- |
| `lib/content/trust.ts` (new) | 데모 데이터: `CERTIFICATIONS`, `TESTIMONIALS`, `HISTORY`, `PARTNERS`, `STRENGTHS`, `PROCESS_STEPS` + 타입 |
| `lib/home/trust.ts` (new) | 순수 함수 `regionSummary`, `testimonialWork`, `recentHistory`, `historyByYear` |
| `components/home/DemoBadge.tsx` (new) | "데모 데이터" 배지 |
| `components/home/*.tsx` (new) | `QuickCta`, `CertStrip`, `RegionSummary`, `Strengths`, `Testimonials`, `HistoryPreview`, `PartnerStrip`, `FaqPreview`, `ContactSplit` |
| `components/layout/CtaBar.tsx` (new) | 모바일 하단 상담 바(클라이언트, `usePathname`) |
| `app/(site)/page.tsx` | 섹션 조립, 과정 6단계 |
| `app/(site)/company/page.tsx` | 연혁 · 인증 섹션 |
| `components/layout/Footer.tsx` | `CtaBar` 렌더 |
| `styles/pages/_home-trust.scss` (new), `styles/layout/_cta-bar.scss` (new), `styles/pages/_company.scss`, `styles/layout/_footer.scss`, `styles/style.scss` | 스타일 |

---

### Task 1: 데모 데이터와 순수 함수

**Files:**
- Create: `lib/content/trust.ts`, `lib/home/trust.ts`
- Test: `tests/unit/homeTrust.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // lib/content/trust.ts — 파일 머리말: "⚠️ 포트폴리오 데모용 가상 데이터. 실제 회사 · 인증 · 고객 · 협력사가 아님."
  export type Certification = { name: string; issuer: string; number: string };
  export type Testimonial = { quote: string; who: string; category: string; regionCode: string };
  export type HistoryItem = { year: number; month?: number; text: string };
  export type Partner = { name: string };
  export type Strength = { title: string; desc: string };
  export type ProcessStep = { title: string; desc: string };
  export const CERTIFICATIONS: Certification[]; // 5개
  export const TESTIMONIALS: Testimonial[];     // 4개, 분야 서로 다르게
  export const HISTORY: HistoryItem[];          // 2011~2026, 10개 이상, 연도 내림차순
  export const PARTNERS: Partner[];             // 8개
  export const STRENGTHS: Strength[];           // 4개: 직영 시공 · 투명 견적 · 하자보수 · 안전관리
  export const PROCESS_STEPS: ProcessStep[];    // 6개: 상담·현장 확인 / 견적·계약 / 설계·자재 확정 / 시공 / 준공 검수 / 사후 관리
  // lib/home/trust.ts
  export type RegionSummary = { regionCount: number; top: { label: string; count: number }[] };
  export function regionSummary(works: Work[], top?: number /* 5 */): RegionSummary | null;
  export function testimonialWork(t: Testimonial, works: Work[]): Work | null;
  export function recentHistory(items: HistoryItem[], n?: number /* 5 */): HistoryItem[];
  export function historyByYear(items: HistoryItem[]): { year: number; items: HistoryItem[] }[];
  ```
- 후기 연결 기준(환경마다 실적 id가 달라서 id 대신 사용): `category`와 `region.code`가 같은 실적 중 `status === "completed"`인 첫 번째. 시드 기준 후보: steel·gg-yongin, commercial·gg-anyang, floor·gg-suwon, civil·gg-icheon, residence·gg-siheung.

- [ ] **Step 1: Write the failing tests** (`tests/unit/homeTrust.test.ts`, Work 픽스처는 `portfolioFilters.test.ts`의 `make` 패턴)

```ts
it("regionSummary counts regions, sorts by count and keeps top N", () => {
  // 시흥 3, 수원 2, 이천 1, 지역 없음 1
  expect(regionSummary(works, 2)).toEqual({ regionCount: 3, top: [{ label: "경기 시흥시", count: 3 }, { label: "경기 수원시", count: 2 }] });
});
it("regionSummary is null when no work has a region", () => {
  expect(regionSummary([make({ region: null })])).toBeNull();
  expect(regionSummary([])).toBeNull();
});
it("testimonialWork picks the first completed work in the same category and region", () => { /* in_progress 먼저 있어도 completed 반환 */ });
it("testimonialWork is null when nothing matches", () => { expect(testimonialWork(t, [])).toBeNull(); });
it("recentHistory returns the newest n, historyByYear groups newest year first", () => { /* ... */ });
it("demo data follows the demo rules", () => {
  for (const c of CERTIFICATIONS) expect(c.number).toMatch(/^데모-\d{4}-\d{2}$/);
  expect(new Set(PARTNERS.map((p) => p.name)).size).toBe(PARTNERS.length);
  expect(PARTNERS.length).toBe(8);
  expect(STRENGTHS).toHaveLength(4);
  expect(PROCESS_STEPS).toHaveLength(6);
  expect(Math.min(...HISTORY.map((h) => h.year))).toBe(2011);
  for (const t of TESTIMONIALS) expect(t.who).toMatch(/ · .+고객$/);
});
```
(`regionLabel` 결과가 `"${sido} ${name}"`이므로 픽스처 sido는 "경기".)

- [ ] **Step 2: Run to verify it fails** — `npx vitest run --project unit tests/unit/homeTrust.test.ts` → FAIL (모듈 없음)
- [ ] **Step 3: Implement** `lib/content/trust.ts`(데이터 · 문구는 데모 규칙 안에서 자유), `lib/home/trust.ts`(`regionSummary`는 기존 `groupByRegion` + `regionLabel` 재사용)
- [ ] **Step 4: Run to verify it passes** — 같은 명령 → PASS
- [ ] **Step 5: Commit** — `feat: Add demo trust content and home summary helpers`

### Task 2: 메인 섹션 컴포넌트와 조립

**Files:**
- Create: `components/home/{DemoBadge,QuickCta,CertStrip,RegionSummary,Strengths,Testimonials,HistoryPreview,PartnerStrip,FaqPreview,ContactSplit}.tsx`, `styles/pages/_home-trust.scss`
- Modify: `app/(site)/page.tsx`, `styles/style.scss`(`@use 'pages/home-trust';`), `styles/pages/_main.scss`(과정 6단계 그리드: PC 3열 × 2, 모바일 1열)
- Test: `tests/unit/HomeTrust.test.tsx`, `tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: Task 1의 데이터 · 함수.
- Produces (모두 서버 컴포넌트, 기본 export 아님):
  - `DemoBadge()` → `<span className="demo-badge">데모 데이터</span>`
  - `QuickCta()` → `section.quick-cta`, 링크 3개: `견적문의`→`/contact`, `방문예약`→`/contact/visit`, `전화 상담`→`telHref(SITE.phone)`
  - `RegionSummary({ works }: { works: Work[] })` → `regionSummary` null이면 `null`, 아니면 "시공 지역 N곳" + 상위 5 + `/portfolio?view=map` 링크
  - `Testimonials({ works }: { works: Work[] })` → 카드마다 `testimonialWork`가 있으면 `<Link href={`/portfolio/${id}`}>`, 없으면 링크 없는 `<article>`
  - `FaqPreview({ faqs }: { faqs: Faq[] })` → 0개면 `null`; 상위 4개를 `<details><summary>`로, `/contact/faq` "전체 보기" 링크
  - `ContactSplit()` → 기존 `main-contact` 자리: 견적문의 카드 · 방문예약 카드 + 전화
  - 나머지(`CertStrip`, `Strengths`, `HistoryPreview`, `PartnerStrip`)는 props 없음. DEMO 섹션 4개는 `section`에 `data-demo` 속성과 제목 옆 `DemoBadge`.
- 섹션 순서(`page.tsx`): 메인 비주얼 → QuickCta → CertStrip → 소개 → 숫자 → 사업분야 → 대표 실적(+ 그 아래 RegionSummary) → Strengths → 과정(`PROCESS_STEPS`, 1단계 설명 아래 견적 · 예약 링크) → Testimonials → HistoryPreview(`/company#history` 링크) → PartnerStrip → FaqPreview → ContactSplit → LocationMap. `getFaqs()`를 기존 `Promise.all`에 추가.
- 기존 E2E가 기대하는 클래스 · 문구(`.main-visual__tit`, `.main-stats__num`, `.main-work .sec-tit__ko` "대표 실적")는 유지.

- [ ] **Step 1: Write the failing component tests** (`tests/unit/HomeTrust.test.tsx`, `afterEach(cleanup)` 필수 — 이전 CI 실패 원인)

```tsx
it("Testimonials links a card only when a matching work exists", () => {
  render(<Testimonials works={[make({ id: 77, category: TESTIMONIALS[0].category, region: { code: TESTIMONIALS[0].regionCode, ... }, status: "completed" })]} />);
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/portfolio/77");
  expect(screen.getByText("데모 데이터")).toBeInTheDocument();
});
it("FaqPreview renders nothing without faqs and at most 4 questions otherwise", () => { /* [] → container 비어 있음; 6개 → summary 4개 */ });
it("RegionSummary renders nothing when no work has a region", () => { /* container.firstChild null */ });
it("QuickCta links to quote, visit booking and phone", () => {
  // hrefs: "/contact", "/contact/visit", "tel:00000000000" 형식(telHref 결과)
});
```
- [ ] **Step 2: Run to verify it fails** — `npx vitest run --project unit tests/unit/HomeTrust.test.tsx` → FAIL
- [ ] **Step 3: Implement components, page assembly and SCSS** (배경 리듬: 흰 / `$c-bg` / `$c-primary-dk` 교차; 협력사 띠는 CSS `@keyframes` 가로 흐름, reduced-motion에서 `animation: none`, 목록을 두 번 렌더하되 두 번째는 `aria-hidden`)
- [ ] **Step 4: Run to verify it passes** — 같은 명령 → PASS
- [ ] **Step 5: Add E2E** (`tests/e2e/pages.spec.ts`)

```ts
test("main leads to visit booking and marks demo sections", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".quick-cta a[href='/contact/visit']")).toBeVisible();
  await expect(page.locator("section[data-demo] .demo-badge")).toHaveCount(4);
  const faq = page.locator(".faq-preview details").first();
  await faq.scrollIntoViewIfNeeded();
  await faq.locator("summary").click();
  await expect(faq).toHaveAttribute("open", "");
});
```
- [ ] **Step 6: Run** — `npx tsc --noEmit && npm run -s lint && npx vitest run --project unit` → 0 errors, all pass; `npm run test:e2e -- pages.spec.ts`(로컬 Supabase 실행 중) → pass
- [ ] **Step 7: Commit** — `feat: Expand the home page with trust sections and booking paths`

### Task 3: 모바일 하단 상담 바

**Files:**
- Create: `components/layout/CtaBar.tsx`, `styles/layout/_cta-bar.scss`
- Modify: `components/layout/Footer.tsx`(QuickMenu 뒤에 `<CtaBar />`), `styles/layout/_footer.scss`(`@include tab`에서 `.quick { bottom: 76px; }`), `styles/style.scss`
- Test: `tests/unit/CtaBar.test.tsx`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- Produces: `CtaBar()` 클라이언트 컴포넌트 → `nav.cta-bar[aria-label="빠른 상담"]`, 링크 `전화`(tel) · `견적문의`(/contact) · `방문예약`(/contact/visit). `usePathname()`이 링크 경로와 같으면 `aria-current="page"`.
- CSS: 기본 `display: none`; `@include tab`에서 `position: fixed; bottom: 0; height: 60px(+ env(safe-area-inset-bottom))`, 3등분. 같은 미디어쿼리에서 `body { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }`.

- [ ] **Step 1: Write the failing unit test** — `next/navigation`을 `vi.mock`으로 `usePathname: () => "/contact/visit"`; 방문예약 링크만 `aria-current="page"`, 링크 3개 href 확인.
- [ ] **Step 2: Run to verify it fails** — `npx vitest run --project unit tests/unit/CtaBar.test.tsx` → FAIL
- [ ] **Step 3: Implement** `CtaBar.tsx`, SCSS, Footer 연결
- [ ] **Step 4: Run to verify it passes** → PASS
- [ ] **Step 5: Add E2E** (`tests/e2e/layout.spec.ts`, 기존 mobile describe 안 또는 `test.use({ viewport: { width: 390, height: 844 } })`)

```ts
test("mobile CTA bar is fixed at the bottom without hiding the footer", async ({ page }) => {
  await page.goto("/company");
  const bar = page.locator("nav.cta-bar");
  await expect(bar).toBeVisible();
  await page.locator(".footer__copy").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const copy = await page.locator(".footer__copy").boundingBox();
  const barBox = await bar.boundingBox();
  expect(copy!.y + copy!.height).toBeLessThanOrEqual(barBox!.y);
  const quick = await page.locator(".quick__btn--tel").boundingBox();
  expect(quick!.y + quick!.height).toBeLessThanOrEqual(barBox!.y);
});
test("desktop and admin pages have no CTA bar", async ({ page }) => { /* 1280px에서 / → hidden; /admin/login → count 0 */ });
```
(Lenis 부드러운 스크롤 때문에 위치가 늦게 맞으면 `reducedMotion: "reduce"` 사용.)
- [ ] **Step 6: Run** — unit 전체 + `npm run test:e2e -- layout.spec.ts` → pass
- [ ] **Step 7: Commit** — `feat: Add a mobile bottom bar for call, quote and visit booking`

### Task 4: 회사소개 연혁 · 인증

**Files:**
- Modify: `app/(site)/company/page.tsx`, `styles/pages/_company.scss`
- Test: `tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `HISTORY`, `CERTIFICATIONS`, `historyByYear`, `DemoBadge`.
- 핵심가치(`.vision`) 뒤에 `section#history.history[data-demo]`(연도별 그룹, 세로 타임라인) → `section.certs[data-demo]`(카드: 이름 · 발급 기관 · 번호). 메인 `HistoryPreview`의 `/company#history` 링크가 여기로 온다(헤더 높이만큼 `scroll-margin-top: $header-h`, 모바일 `$header-h-m`).

- [ ] **Step 1: Write the failing E2E**

```ts
test("company page shows demo history and certifications", async ({ page }) => {
  await page.goto("/company#history");
  await expect(page.locator("#history")).toBeInViewport();
  await expect(page.locator("#history .demo-badge")).toBeVisible();
  await expect(page.locator("#history")).toContainText("2011");
  await expect(page.locator(".certs li").first()).toContainText(/데모-\d{4}-\d{2}/);
});
```
- [ ] **Step 2: Run to verify it fails** — `npm run test:e2e -- pages.spec.ts -g "company page shows"` → FAIL
- [ ] **Step 3: Implement** sections + SCSS
- [ ] **Step 4: Run to verify it passes** → PASS
- [ ] **Step 5: Commit** — `feat: Add demo history and certifications to the company page`

### Task 5: 문서 · 전체 검증 · PR

**Files:**
- Modify: `README.md`(5단계 절 뒤 "6단계: 메인 신뢰 · 전환" 절 — 섹션 목록, 데모 데이터 규칙과 `lib/content/trust.ts` 경고, "업력 수치를 바꾸면 연혁 첫 해도 함께"; 로드맵 `- [x] **6단계**` 한 줄)
- Add: spec · plan 문서

- [ ] **Step 1: Full checks** — `npx tsc --noEmit`, `npm run -s lint`(errors 0), `npx vitest run --project unit`, `npm run build`, `npm run test:e2e` → 모두 통과
- [ ] **Step 2: Visual check** — 로컬 `npm run start`에서 메인 · 회사소개를 1440px · 390px로 Playwright 스크린샷, 겹침 · 넘침 없음 확인
- [ ] **Step 3: Commit + push + PR** — `docs: Document stage 6 home trust and conversion` 후 PR(본문에 데모 규칙 · 스크린샷 설명 · "DB 변경 없음")
- [ ] **Step 4: Lighthouse** — Vercel 미리보기 주소로 모바일 메인 · 회사소개 측정. 메인 성능이 74 미만이거나 접근성 100 미만이면 원인(새 섹션 이미지 · 레이아웃 이동)을 고친 뒤 다시 측정, 결과를 PR 본문과 README 표에 기록
