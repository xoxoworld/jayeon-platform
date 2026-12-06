# 자연건축 플랫폼 1단계 — 공개 사이트 이식 + DB 읽기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** JAYEON-CONSTRUCTION 정적 사이트를 Next.js App Router로 옮기고, 시공실적 · FAQ · 메인 숫자를 Supabase에서 읽어 배포된 상태로 만든다.

**Architecture:** Next.js 16 App Router 단일 앱. 공개 페이지는 쿠키 없는 Supabase 클라이언트(anon 키)로 읽고 `"use cache"` + `cacheTag`로 캐시한다(2~4단계의 관리자 변경이 `updateTag`로 무효화할 태그를 지금 정한다). 스키마 · RLS · Storage 버킷은 Supabase CLI 마이그레이션으로 관리한다.

**Tech Stack:** next 16.5 · react 19.3 · typescript · sass 1.108 · gsap 3.15 · swiper 14.5 · lenis 1.3 · @supabase/supabase-js 2.120 · supabase CLI 3.5 · zod 4.6 · vitest 5.1 · @playwright/test 1.65 · sharp 0.35

**Spec:** `docs/superpowers/specs/2026-12-07-jayeon-platform-design.md` (1단계 = §7의 "공개 사이트 이식 + DB 읽기")

**원본 사이트:** https://github.com/xoxoworld/JAYEON-CONSTRUCTION (`main`). 마크업은 `*/index.html`, `partials/*.html`, 스타일은 `src/scss/**`, 동작은 `src/js/**`에서 가져온다. 원본 저장소는 수정하지 않는다.

**이 계획의 범위:** 스펙의 4단계 중 1단계만. 2단계(문의 API + 관리자 문의), 3단계(시공실적 CMS), 4단계(FAQ · 설정 관리, 테스트 · README 마무리)는 1단계가 끝난 뒤 각각 별도 계획으로 쓴다. `profiles` · `inquiries` · `inquiry_notes` · `rate_limits` 테이블과 관리자 화면은 이 계획에 없다.

## Global Constraints

- 스택: Next.js(App Router, TypeScript) + Supabase(Postgres · Auth · Storage) + Vercel, 무료 플랜 범위.
- 공개 저장소. 비밀 키는 환경변수로만, 커밋 금지. `.env.local`은 `.gitignore`.
- 데모 데이터는 전부 가짜다. 전화 · 메일 · 주소는 데모 값으로 바꾼다: 전화 `000-0000-0000`, 메일 `demo@jayeon-platform.example`, 주소 `경기도 데모시 포트폴리오로 1` (설계자 결정). 원본의 `[redacted-phone]`, `[redacted-email]`, 실제 주소 문자열이 저장소 어디에도 남으면 안 된다.
- 공개 페이지 데이터 조회는 쿠키 없는 클라이언트로만 한다(`use cache` 안에서 요청별 쿠키 사용 불가).
- 스키마 변경은 전부 `supabase/migrations/*.sql` 파일로.
- 카테고리 slug는 원본과 동일: `steel`(철골 · 판넬) · `residence`(주거 · 인테리어) · `commercial`(상업공간) · `civil`(토목 · 철거) · `floor`(방수 · 바닥).
- 캐시 태그 이름(2~4단계가 무효화에 사용): `works`, `categories`, `faqs`, `site-stats`.
- 기존 SCSS 디자인 유지가 우선. UI 라이브러리를 추가하지 않는다.
- Docker가 로컬에 없다. 로컬 개발과 통합 테스트는 **호스팅된 Supabase 개발 프로젝트**를 쓰고, CI는 `supabase start`(GitHub Actions 러너에는 Docker가 있음)로 격리된 로컬 DB를 쓴다. 두 환경 모두 같은 환경변수 이름을 읽는다.

환경변수 이름(전 단계 공통):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY        # 시드 스크립트와 테스트에서만. 앱 런타임 코드에서 import 금지(1단계)
NEXT_PUBLIC_NAVER_MAP_KEY        # 원본 VITE_NAVER_MAP_KEY
NEXT_PUBLIC_KAKAO_MAP_KEY        # 원본 VITE_KAKAO_MAP_KEY
```

## Review Focus

1. **DB가 비었거나 Supabase 호출이 실패할 때** — 공개 페이지는 500이 아니라 빈 상태 문구로 렌더된다(시공실적 "등록된 시공실적이 없습니다.", FAQ "등록된 질문이 없습니다.", 메인 숫자 섹션은 숨김). → Task 4, 7, 8에 테스트.
2. **알 수 없는 `?cat=` 값** (`/portfolio?cat=xyz`, `?cat=`) — 전체 목록으로 보이고 "전체" 탭이 활성. → Task 7에 테스트.
3. **비공개(`is_published=false`) 실적 · FAQ** — anon으로는 어떤 경로로도 보이지 않는다. → Task 2 RLS 테스트, Task 4 데이터 테스트.
4. **`prefers-reduced-motion` 또는 JS 로드 실패** — GSAP 등장 애니메이션 대상이 처음부터 `opacity:0`이면 내용이 안 보인다. 사용자는 내용이 보이길 기대한다. → Task 5에 테스트.
5. **지도 키 미설정** — 오시는 길 페이지는 지도 대신 데모 주소 텍스트와 길찾기 안내를 보여준다(빈 상자 · 콘솔 에러 없음). → Task 6에 테스트.

---

## File Structure

```
jayeon-platform/
├─ app/
│  ├─ layout.tsx                    루트 레이아웃(폰트, 전역 SCSS, Header/Footer, MotionProvider)
│  ├─ page.tsx                      메인
│  ├─ company/page.tsx · company/location/page.tsx
│  ├─ business/page.tsx · guide/page.tsx
│  ├─ portfolio/page.tsx            searchParams.cat → PortfolioList
│  ├─ contact/page.tsx · contact/faq/page.tsx
│  └─ not-found.tsx
├─ components/
│  ├─ layout/Header.tsx · Footer.tsx · SubVisual.tsx(서브 상단)
│  ├─ motion/MotionProvider.tsx     Lenis + GSAP ScrollTrigger 등록(client)
│  ├─ motion/Reveal.tsx             원본 modules/reveal.js 대체(client)
│  ├─ main/StatsCounter.tsx         data-count 카운트업(client)
│  ├─ portfolio/PortfolioList.tsx   필터 · 12개씩 더보기(client)
│  ├─ portfolio/WorkViewer.tsx      Swiper 모달(client)
│  ├─ location/LocationMap.tsx      지도 + 키 없을 때 대체(client)
│  └─ contact/ContactForm.tsx       1단계: UI만, 제출 비활성
├─ lib/
│  ├─ supabase/public.ts            createPublicClient()
│  ├─ data/works.ts · faqs.ts · stats.ts · categories.ts
│  ├─ portfolio/category.ts         parseCategory()
│  └─ site.ts                       SITE 데모 연락처 상수
├─ styles/                          원본 src/scss 복사 후 Next용 조정
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/20261207000001_public_content.sql
│  └─ seed/                         categories.json · works.json · faqs.json · stats.json
├─ scripts/seed.ts                  JSON + 이미지 → DB · Storage
├─ tests/
│  ├─ unit/*.test.ts
│  ├─ integration/*.test.ts         실제 Supabase 대상(anon/service 키)
│  └─ e2e/*.spec.ts                 Playwright
└─ .github/workflows/ci.yml
```

---

### Task 1: 프로젝트 골격 + CI

**Files:**
- Create: `package.json`, `next.config.ts`, `tsconfig.json`, `.gitignore`, `.env.example`, `vitest.config.ts`, `playwright.config.ts`, `app/layout.tsx`, `app/page.tsx`(임시), `tests/unit/smoke.test.ts`, `.github/workflows/ci.yml`, `README.md`(임시 한 단락)

**Interfaces:**
- Produces: npm 스크립트 `dev` · `build` · `lint` · `typecheck`(`tsc --noEmit`) · `test:unit`(`vitest run tests/unit`) · `test:int`(`vitest run tests/integration`) · `test:e2e`(`playwright test`) · `seed`(`tsx scripts/seed.ts`)

- [ ] **Step 1: (사용자 작업) GitHub에 빈 공개 저장소 `xoxoworld/jayeon-platform` 생성.** 기존 `jayeon-platform/docs` 폴더에서 `git init` 후 원격 연결.
- [ ] **Step 2: `create-next-app`으로 TypeScript · App Router · ESLint · src 폴더 없음 · Tailwind 없음 구성으로 현재 폴더에 생성**, `sass gsap swiper lenis @supabase/supabase-js zod` 및 dev `vitest @vitejs/plugin-react jsdom @testing-library/react @playwright/test supabase tsx sharp` 설치. 단위 테스트는 jsdom 환경(`tests/unit/**/*.test.tsx`), 통합 테스트는 node 환경.
- [ ] **Step 3: `next.config.ts`에 `cacheComponents: true`, `images.remotePatterns`에 `NEXT_PUBLIC_SUPABASE_URL`의 호스트 `/storage/v1/object/public/**` 허용.**
- [ ] **Step 4: 실패하는 스모크 테스트 작성** — `tests/unit/smoke.test.ts`: `expect(SITE.phone).toBe('000-0000-0000')`, `expect(SITE.email).toBe('demo@jayeon-platform.example')` (`lib/site.ts`에서 import).
- [ ] **Step 5: `npm run test:unit` → FAIL (모듈 없음)**
- [ ] **Step 6: `lib/site.ts`에 `export const SITE = { name: '자연건축', phone, email, address, demoNotice }` 작성** — 값은 Global Constraints의 데모 값, `demoNotice = '포트폴리오 데모 사이트입니다. 실제 정보를 입력하지 마세요.'`
- [ ] **Step 7: `npm run test:unit` → PASS, `npm run build` → 성공**
- [ ] **Step 8: `ci.yml` 작성** — push/PR에서 `lint` · `typecheck` · `test:unit` · `build`. (통합 · E2E 잡은 Task 2, 9에서 추가)
- [ ] **Step 9: Commit** `chore: scaffold Next.js app with test and CI setup`

---

### Task 2: 공개 콘텐츠 스키마 + RLS + Storage 버킷

**Files:**
- Create: `supabase/config.toml`(`supabase init`), `supabase/migrations/20261207000001_public_content.sql`, `tests/integration/helpers.ts`, `tests/integration/rls-public.test.ts`
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Produces (테이블):
  - `categories(slug text pk, label text not null, sort_order int not null)`
  - `works(id bigint generated by default as identity pk, category_slug text not null references categories, title text, location text, completed_on date, cover_path text, is_published boolean not null default true, sort_order int not null default 0, created_at timestamptz not null default now())`
  - `work_images(id bigint identity pk, work_id bigint not null references works on delete cascade, path text not null, thumb_path text not null, width int, height int, sort_order int not null default 0)`
  - `faqs(id bigint identity pk, question text not null, answer text not null, sort_order int not null default 0, is_published boolean not null default true)`
  - `site_stats(key text pk, label text not null, value int not null, suffix text not null default '', sort_order int not null default 0)`
  - Storage 버킷 `portfolio` (public read)
  - 시드 구분: `works`, `faqs`에 `is_seed boolean not null default false` (스펙 §5.2 — 4단계 초기화 작업이 사용)
- Produces (테스트 헬퍼): `anonClient(): SupabaseClient`, `serviceClient(): SupabaseClient` in `tests/integration/helpers.ts`

- [ ] **Step 1: (사용자 작업) Supabase에 개발 프로젝트 생성**, `.env.local`에 URL · anon · service role 키 입력, `npx supabase login` · `npx supabase link`.
- [ ] **Step 2: 실패하는 RLS 테스트 작성** — `rls-public.test.ts`, 각 테스트는 service 클라이언트로 데이터를 만들고 끝나면 지운다:
  - `anon reads published works` — 공개 work 1건 insert 후 anon select에 포함
  - `anon cannot read unpublished works` — `is_published=false` 건이 anon select에 없음
  - `anon cannot read images of unpublished works` — 비공개 work의 `work_images`가 anon에 안 보임
  - `anon cannot read unpublished faqs`
  - `anon cannot insert, update, delete` — works · faqs · site_stats · categories 각각에 anon insert가 error 반환(`error` not null), update/delete는 영향 행 0
  - `anon reads categories and site_stats`
- [ ] **Step 3: `npm run test:int` → FAIL (테이블 없음)**
- [ ] **Step 4: 마이그레이션 작성** — 위 테이블, 모든 테이블 `enable row level security`, anon/authenticated select 정책: `works`·`faqs`는 `is_published`, `work_images`는 `exists (select 1 from works w where w.id = work_id and w.is_published)`, `categories`·`site_stats`는 전체. 쓰기 정책은 만들지 않는다(1단계에는 쓰기 주체가 service role뿐). 버킷 `portfolio` 생성(public).
- [ ] **Step 5: `npx supabase db push` → 개발 프로젝트에 적용, `npm run test:int` → PASS**
- [ ] **Step 6: CI에 `integration` 잡 추가** — `supabase/setup-cli` 액션 → `supabase start` → `supabase status -o env`로 환경변수 주입 → `npm run test:int`.
- [ ] **Step 7: Commit** `feat(db): add public content schema with RLS and portfolio bucket`

---

### Task 3: 시드 데이터 + 시드 스크립트

**Files:**
- Create: `supabase/seed/categories.json`, `works.json`, `faqs.json`, `stats.json`, `lib/seed/mapWorks.ts`, `scripts/seed.ts`, `tests/unit/mapWorks.test.ts`
- 원본에서 가져올 것: `src/js/data/portfolio.js`의 `CATEGORY` · `WORKS`(순서 유지), `contact/faq.html`의 질문/답변, `index.html`의 `data-count` 4개(15 · 500 · 5 · 92)와 각 라벨 · 단위 문구, `public/images/portfolio/*.webp`(원본 + `_s` 썸네일)

**Interfaces:**
- Produces: `mapWorks(entries: { id: number; cat: string }[], categories: string[]): { rows: WorkSeedRow[]; images: WorkImageSeedRow[] }`
  - `WorkSeedRow = { legacy_id: number; category_slug: string; sort_order: number; cover_path: string; is_published: true; is_seed: true }`
  - `WorkImageSeedRow = { legacy_id: number; path: string; thumb_path: string; sort_order: 0 }`
  - 경로 규칙: `works/{legacy_id}.webp`, `works/{legacy_id}_s.webp`
- Produces: `npm run seed` — 멱등. service 키로 categories · site_stats upsert, `is_seed=true`인 works · faqs를 지우고 다시 넣고, 이미지를 `portfolio` 버킷에 upsert. (4단계 야간 초기화가 이 스크립트의 DB 부분을 재사용할 수 있도록 `seedDatabase(client)`와 `uploadImages(client, dir)`를 분리 export)

- [ ] **Step 1: 실패하는 단위 테스트 작성** — `mapWorks.test.ts`:
  - 입력 순서가 `sort_order` 0,1,2…로 보존됨
  - `{ id: 5878, cat: 'residence' }` → `cover_path === 'works/5878.webp'`, 이미지 `thumb_path === 'works/5878_s.webp'`
  - 모르는 카테고리(`'xyz'`)가 있으면 `throw` (메시지에 id 포함)
- [ ] **Step 2: `npm run test:unit` → FAIL**
- [ ] **Step 3: `lib/seed/mapWorks.ts` 구현, seed JSON 작성, 원본 이미지를 `supabase/seed/images/`에 복사**(이미 최적화된 webp라 재가공 없음)
- [ ] **Step 4: `npm run test:unit` → PASS**
- [ ] **Step 5: `scripts/seed.ts` 구현 후 `npm run seed` 두 번 실행** → 두 번째 실행 뒤에도 `select count(*) from works` 가 `WORKS` 길이와 같음(중복 없음)
- [ ] **Step 6: CI integration 잡에서 `supabase start` 다음에 `npm run seed` 실행하도록 추가**
- [ ] **Step 7: Commit** `feat(db): seed categories, works, faqs, stats from original site`

---

### Task 4: 공개 데이터 계층

**Files:**
- Create: `lib/supabase/public.ts`, `lib/data/categories.ts`, `lib/data/works.ts`, `lib/data/faqs.ts`, `lib/data/stats.ts`, `lib/portfolio/category.ts`, `tests/unit/category.test.ts`, `tests/integration/data.test.ts`

**Interfaces:**
- Produces:
  - `createPublicClient(): SupabaseClient` — anon 키, `auth.persistSession=false`, 쿠키 미사용
  - `type Category = { slug: string; label: string }` / `getCategories(): Promise<Category[]>` — tag `categories`
  - `type Work = { id: number; category: string; categoryLabel: string; title: string | null; coverUrl: string; images: { url: string; thumbUrl: string }[] }` / `getWorks(): Promise<Work[]>` — tag `works`, `sort_order` 오름차순, 공개 URL은 `storage.from('portfolio').getPublicUrl`
  - `type Faq = { id: number; question: string; answer: string }` / `getFaqs(): Promise<Faq[]>` — tag `faqs`
  - `type SiteStat = { key: string; label: string; value: number; suffix: string }` / `getSiteStats(): Promise<SiteStat[]>` — tag `site-stats`
  - `parseCategory(raw: string | string[] | undefined, known: string[]): string | 'all'`
  - 모든 `get*`는 `'use cache'` + `cacheLife('max')` + 해당 `cacheTag`. Supabase 오류 시 `console.error` 후 빈 배열 반환(Review Focus 1).

- [ ] **Step 1: 실패하는 테스트 작성**
  - `category.test.ts`: `parseCategory('steel', known) === 'steel'`, `parseCategory('xyz', known) === 'all'`, `parseCategory('', known) === 'all'`, `parseCategory(undefined, known) === 'all'`, `parseCategory(['civil','steel'], known) === 'civil'`
  - `data.test.ts`(시드된 DB 대상, 캐시 없이 호출되도록 내부 `fetchWorks` 등 비캐시 함수를 함께 export하여 테스트): 시드 works 수 일치, 비공개로 바꾼 1건은 결과에 없음, `coverUrl`이 `/storage/v1/object/public/portfolio/works/`를 포함, URL이 잘못된 클라이언트로 호출하면 `[]` 반환
- [ ] **Step 2: 테스트 실행 → FAIL**
- [ ] **Step 3: 구현** — 비캐시 `fetchX(client)` + 캐시 래퍼 `getX()` 구조
- [ ] **Step 4: `npm run test:unit && npm run test:int` → PASS**
- [ ] **Step 5: Commit** `feat: add cached public data layer`

---

### Task 5: 전역 스타일 · 레이아웃 · 모션

**Files:**
- Create: `styles/**`(원본 `src/scss/abstracts · base · components · layout` 복사), `app/globals.scss`, `components/layout/Header.tsx`, `Footer.tsx`, `SubVisual.tsx`, `components/motion/MotionProvider.tsx`, `components/motion/Reveal.tsx`, `tests/e2e/layout.spec.ts`
- Modify: `app/layout.tsx`
- 원본: `partials/head.html` · `header.html` · `footer.html`, `src/js/modules/header.js` · `smooth.js` · `reveal.js` · `quick.js` · `anchorTab.js`

**Interfaces:**
- Produces: `<Reveal as?: keyof JSX.IntrinsicElements; delay?: number; children />`, `<SubVisual title: string; eyebrow?: string; image: string />`, `useLenis(): Lenis | null`(MotionProvider 컨텍스트)
- 메뉴 구조는 원본 header.html과 동일한 경로(`/company`, `/company/location`, `/business`, `/portfolio`, `/guide`, `/contact`, `/contact/faq`)

- [ ] **Step 1: 실패하는 E2E 작성** — `layout.spec.ts`:
  - 데스크톱: 헤더에 위 7개 링크가 모두 있음, 푸터에 `000-0000-0000`과 `demo@jayeon-platform.example`이 있음
  - 모바일(390px): 메뉴 버튼 클릭 → 메뉴 열림, `Escape` → 닫힘
  - `reducedMotion: 'reduce'`로 메인 접속 → 첫 섹션 제목이 `toBeVisible()`이고 computed `opacity`가 `'1'` (Review Focus 4)
  - JS 비활성(`javaScriptEnabled: false`) → 첫 섹션 제목이 보임 (Review Focus 4)
- [ ] **Step 2: `npm run test:e2e -- layout` → FAIL**
- [ ] **Step 3: 구현** — SCSS 이식 시 `@use` 경로만 조정. Reveal은 초기 숨김을 CSS가 아니라 JS가 마운트 후 적용하고, `matchMedia('(prefers-reduced-motion: reduce)')`면 애니메이션 생략. 원본 `quick.js`(퀵메뉴)의 전화/메일은 `SITE` 상수 사용.
- [ ] **Step 4: `npm run test:e2e -- layout` → PASS**
- [ ] **Step 5: Commit** `feat: port layout, global styles and motion`

---

### Task 6: 정적 성격 페이지 이식 (메인 · 회사소개 · 오시는 길 · 사업분야 · 시공안내)

**Files:**
- Create: `app/page.tsx`, `app/company/page.tsx`, `app/company/location/page.tsx`, `app/business/page.tsx`, `app/guide/page.tsx`, `components/main/StatsCounter.tsx`, `components/location/LocationMap.tsx`, `styles/pages/_main.scss` 등(원본 `src/scss/pages/*`), `tests/e2e/pages.spec.ts`
- 원본: 각 `index.html`, `partials/location-map.html`, `src/js/pages/main.js` · `business.js` · `guide.js`, `src/js/modules/locationMap.js`, `src/scss/components/_loc-map.scss`

**Interfaces:**
- Consumes: `getSiteStats()`, `getWorks()`(메인의 시공실적 미리보기가 원본에 있으면 앞 N개), `SITE`, `Reveal`, `SubVisual`
- Produces: `<StatsCounter stats: SiteStat[] />` (0에서 `value`까지 카운트업, reduced-motion이면 즉시 최종값), `<LocationMap address: string />` (키 없으면 대체 UI)

- [ ] **Step 1: 실패하는 E2E 작성** — `pages.spec.ts`:
  - 5개 경로 모두 200, 각 페이지 `h1`/서브 타이틀이 원본 문구와 같음
  - 메인: 숫자 섹션에 시드 값 `15`, `500`, `5`, `92`가 (reduced-motion에서) 최종값으로 표시
  - 메인: `getSiteStats()`가 빈 배열이면 숫자 섹션이 렌더되지 않음 — 시드를 건드리지 않도록 `StatsCounter`에 `stats=[]`를 주는 단위 렌더 테스트(`tests/unit/StatsCounter.test.tsx`, `@testing-library/react`)로 대체 (Review Focus 1)
  - 오시는 길: 지도 키 없이 빌드한 서버에서 `SITE.address` 텍스트와 "지도 앱에서 길찾기" 링크가 보이고, 콘솔 에러 0건 (Review Focus 5)
  - 전체 페이지 HTML에 `[redacted-phone]`, `[redacted-email]` 문자열이 없음 (Global Constraints)
- [ ] **Step 2: 테스트 실행 → FAIL**
- [ ] **Step 3: 페이지 구현** — 원본 마크업을 JSX로 옮기고, 원본에서 TODO로 남은 임시 문구(대표 인사말 · 핵심가치)는 원본 그대로 두되 실제 회사 연락처 · 주소만 `SITE` 값으로 치환
- [ ] **Step 4: 테스트 실행 → PASS**
- [ ] **Step 5: Commit** `feat: port main, company, location, business and guide pages`

---

### Task 7: 시공실적 페이지 (DB 기반)

**Files:**
- Create: `app/portfolio/page.tsx`, `components/portfolio/PortfolioList.tsx`, `components/portfolio/WorkViewer.tsx`, `styles/pages/_portfolio.scss`, `tests/e2e/portfolio.spec.ts`, `tests/unit/PortfolioList.test.tsx`
- 원본: `portfolio/index.html`, `src/js/pages/portfolio.js`(`PER_PAGE = 12`, 필터 탭, 더보기, Swiper 뷰어 + 키보드 내비게이션)

**Interfaces:**
- Consumes: `getWorks()`, `getCategories()`, `parseCategory()`
- Produces: `<PortfolioList works: Work[]; categories: Category[]; initialCategory: string | 'all' />` — 탭 변경 시 URL `?cat=`을 `router.replace`로 동기화(스크롤 유지), `<WorkViewer works: Work[]; index: number; onClose(): void />`

- [ ] **Step 1: 실패하는 테스트 작성**
  - E2E: `/portfolio` → 카드 12개, 개수 표시가 시드 총수, "더보기" 클릭 → 24개(또는 총수), 끝까지 보면 더보기 숨김
  - E2E: `/portfolio?cat=civil` → 모든 카드 라벨이 "토목 · 철거", 개수 = 시드의 civil 수, "토목 · 철거" 탭 `aria-selected="true"`
  - E2E: `/portfolio?cat=xyz` 와 `/portfolio?cat=` → 전체 목록, "전체" 탭 활성 (Review Focus 2)
  - E2E: 카드 클릭 → 뷰어 열림, `ArrowRight` → 다음 사진, `Escape` → 닫히고 포커스가 클릭한 카드로 복귀
  - 단위: `works=[]` → "등록된 시공실적이 없습니다." 문구, 더보기 없음 (Review Focus 1)
- [ ] **Step 2: 테스트 실행 → FAIL**
- [ ] **Step 3: 구현** — 서버 컴포넌트에서 `searchParams`를 `parseCategory`로 정규화해 `initialCategory` 전달. 이미지는 `next/image`(썸네일 = `thumbUrl`).
- [ ] **Step 4: 테스트 실행 → PASS**
- [ ] **Step 5: Commit** `feat: build DB-driven portfolio page with filter and viewer`

---

### Task 8: FAQ · 견적문의 페이지

**Files:**
- Create: `app/contact/faq/page.tsx`, `app/contact/page.tsx`, `components/contact/ContactForm.tsx`, `styles/pages/_contact.scss`, `tests/e2e/contact.spec.ts`, `tests/unit/FaqList.test.tsx`
- 원본: `contact/index.html`, `contact/faq.html`, `src/js/pages/contact.js`(연락처 자동 하이픈, 필수값 검사, 봇 체크)

**Interfaces:**
- Consumes: `getFaqs()`, `SITE`
- Produces: `<ContactForm disabled: boolean />` — 필드 이름은 원본과 동일(`name`, `phone`, `type`, `area`, `detail`, 개인정보 동의, `botcheck`). 2단계에서 `disabled={false}`와 제출 핸들러를 연결한다. `formatPhone(raw: string): string`(원본 하이픈 규칙)을 `lib/contact/formatPhone.ts`로 export.

- [ ] **Step 1: 실패하는 테스트 작성**
  - 단위: `formatPhone('01012345678') === '010-1234-5678'`, `formatPhone('0212345678') === '021-234-5678'`(원본 규칙 그대로), `formatPhone('010-12a3') === '010-123'`, 11자리 초과 입력은 잘림
  - 단위: FAQ `faqs=[]` → "등록된 질문이 없습니다." (Review Focus 1)
  - E2E: `/contact/faq` → 시드 질문 수만큼 항목, 질문 클릭 시 답변 펼침(`aria-expanded`)
  - E2E: `/contact` → 폼 상단에 `SITE.demoNotice` 문구, 제출 버튼 비활성, 버튼 옆에 "온라인 접수 준비 중입니다." 문구와 데모 전화번호 표시, 공사 분야 옵션 6개(원본과 동일)
- [ ] **Step 2: 테스트 실행 → FAIL**
- [ ] **Step 3: 구현** — Web3Forms 호출 코드는 옮기지 않는다.
- [ ] **Step 4: 테스트 실행 → PASS**
- [ ] **Step 5: Commit** `feat: port FAQ and contact pages (form disabled until stage 2)`

---

### Task 9: 배포 + CI E2E + 1단계 README

**Files:**
- Modify: `.github/workflows/ci.yml`, `README.md`, `.env.example`
- Create: `docs/architecture-stage1.md`(선택: README가 길어지면)

- [ ] **Step 1: (사용자 작업) Vercel에서 `jayeon-platform` 저장소 import**, 환경변수 `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_ANON_KEY`(지도 키는 선택) 등록. 배포 대상 Supabase는 Task 2의 개발 프로젝트를 그대로 쓴다(설계자 결정: 포트폴리오라 프로젝트 1개로 충분, 무료 플랜 2개 한도 보존).
- [ ] **Step 2: CI에 `e2e` 잡 추가** — `supabase start` → `npm run seed` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e`
- [ ] **Step 3: CI 전체 잡 green 확인** — `gh`가 없으면 GitHub Actions 탭에서 확인
- [ ] **Step 4: 배포 URL에서 수동 확인** — 8개 페이지 열림, `/portfolio?cat=steel` 필터 동작, 소스 보기에 실제 연락처 문자열 없음
- [ ] **Step 5: README 1단계 버전** — 프로젝트 소개(왜 만들었나 · 원본 사이트 링크), 데모 URL, 아키텍처 다이어그램(현재 단계), ERD(공개 콘텐츠 테이블), 로컬 실행법(호스팅 개발 프로젝트 + `npm run seed`), 로드맵(2~4단계). 트러블슈팅은 실제로 겪은 것만 기록.
- [ ] **Step 6: Commit** `docs: add stage 1 README and e2e CI` 후 push

---

## 단계 완료 조건

- 배포 URL에서 8개 공개 페이지가 원본과 같은 디자인 · 인터랙션으로 동작한다.
- 시공실적 · FAQ · 메인 숫자는 Supabase에서 읽는다.
- CI(lint · typecheck · unit · integration · e2e)가 green이다.
- 저장소 어디에도 실제 회사 연락처와 비밀 키가 없다.
