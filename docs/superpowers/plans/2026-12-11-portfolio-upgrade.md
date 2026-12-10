# 시공실적 고도화 (Stage 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 실적 상세 페이지, 진행중/준공 상태, 검색·연도·상태 필터, 시·군·구 단위 실적 지도, 메인 대표 실적을 추가하고, 시드 실적 93개를 데모 정보로 채운다.

**Architecture:** DB에 `regions`(고정 시·군·구 목록)와 `works` 새 컬럼을 추가하고 RLS·컬럼 GRANT로 지킨다. 공개 화면은 기존 `getWorks()`(`"use cache"` + `TAGS.works`) 결과 하나로 목록·필터·지도·상세·메인을 모두 그린다(실적 93개 규모). 필터·묶기·표시 형식은 순수 함수(`lib/portfolio/*`)로 두고 단위 테스트한다.

**Tech Stack:** Next.js 16 App Router (Cache Components) · React 19 · TypeScript · Supabase Postgres (RLS) · Zod · SCSS · Vitest (unit / integration) · Playwright

**Spec:** `docs/superpowers/specs/2026-12-11-portfolio-upgrade-design.md`

## Global Constraints

- 위치는 **시·군·구까지만**. 주소·번지·발주처 이름을 받는 입력칸이나 컬럼을 만들지 않는다.
- 상세 URL(`/portfolio/[id]`)의 id는 어떤 경로(마이그레이션, `npm run seed`)로도 바뀌지 않는다.
- 권한은 DB가 강제한다: 새 컬럼은 `authenticated`의 컬럼 GRANT에 추가, 기존 RLS 정책은 바꾸지 않는다.
- `location` 컬럼은 이번 PR에서 지우지 않는다(코드에서만 사용 중단). 삭제는 Task 11(병합 후 별도 PR).
- 목록 보기에서는 지도 SDK를 불러오지 않는다. 지도 SDK 로드는 `view=map`에서만.
- 공개 데이터는 기존처럼 `lib/data`의 anon 클라이언트 + `safe()` (실패 시 빈 목록, 페이지는 렌더).
- 로컬 테스트·빌드는 로컬 Supabase env로만(`npm run env:test` → `.env.test.local`). `.env.local`은 운영을 가리키므로 테스트에 쓰지 않는다.
- 새 마이그레이션 파일명: `20261213000001_` 부터 순서대로.
- 화면 문구는 한국어, 기존 SCSS 톤(`styles/pages/_portfolio.scss`, `_main.scss`)을 따른다. 접근성 100 유지.
- 커밋 메시지에 Claude 관련 트레일러(Co-Authored-By, Generated with)를 넣지 않는다.

## Review Focus

1. 검색어에 정규식 특수문자·공백·대소문자(`"(주)"`, `"수원 시"`, `"PEB"`) → 오류 없이 글자 그대로 부분 일치(공백 무시). → Task 4 테스트.
2. 서로 맞지 않는 URL 조합(`?status=in_progress&year=2024`, `?year=abc`, `?status=foo`, `?view=3d`) → 잘못된 값은 기본값, 조합 결과가 0건이면 빈 화면 + "필터 초기화". 500 없음. → Task 4, Task 6 테스트.
3. 상세 경로의 이상한 id(`/portfolio/abc`, `/portfolio/0`, `/portfolio/99999999`, 비공개·데모 실적 id) → 404. → Task 8 테스트.
4. 관리자가 일부 칸만 채운 실적(제목·지역·날짜 없음) → 카드·상세는 대체 제목으로 렌더, 정보 표의 빈 행 숨김, 지도에서는 빠짐. → Task 4, Task 8 테스트.
5. 지도 키가 없거나 SDK 로드 실패 → 지역 목록이 그대로 동작하고 지도 자리에 안내 문구. → Task 7 테스트.

---

## File Structure

| 파일 | 책임 |
|---|---|
| `supabase/migrations/20261213000001_portfolio_details.sql` | `regions` 테이블 + 66행, `works` 새 컬럼·check·FK, GRANT, regions RLS |
| `supabase/migrations/20261213000002_reseed_upsert.sql` | `reseed_public_content` → legacy_id upsert (새 필드 포함) |
| `supabase/migrations/20261213000003_seed_work_details.sql` | 운영 시드 행의 빈 칸만 채우는 UPDATE (생성 파일) |
| `supabase/seed/work-details.json` | 93개 데모 정보 (작성 후 고정) |
| `lib/seed/workDetails.ts` | 데모 정보 타입·검증, 마이그레이션 SQL 생성 함수 |
| `scripts/gen-work-details-sql.ts` | JSON → 마이그레이션 3 파일 생성 |
| `lib/seed/mapWorks.ts` | 시드 행에 상세 필드 합치기 |
| `lib/data/{types,queries,index}.ts` | `Work` 확장, `Region`, `fetchRegions`/`getRegions` |
| `lib/portfolio/filters.ts` | URL 필터 파싱·직렬화·적용, 연도 목록 |
| `lib/portfolio/regions.ts` | 지역별 묶기 |
| `lib/portfolio/format.ts` | 표시용 제목·기간·건축주 라벨, 이전/다음 |
| `lib/works/schema.ts`, `lib/admin/works.ts`, `app/admin/(panel)/works/actions.ts`, `components/admin/{WorkForm,WorkTable}.tsx` | 관리자 새 필드 |
| `components/portfolio/PortfolioList.tsx`, `PortfolioFilters.tsx`, `WorkCard.tsx` | 목록·필터 UI |
| `components/portfolio/RegionList.tsx`, `RegionMap.tsx`, `PortfolioMapView.tsx` | 지도 보기 |
| `app/(site)/portfolio/[id]/page.tsx`, `components/portfolio/WorkDetail.tsx` | 상세 페이지 |
| `app/(site)/page.tsx` | 메인 대표 실적 |
| `app/sitemap.ts` | 실적 URL |
| `styles/pages/_portfolio.scss`, `_main.scss` | 스타일 |

---

### Task 1: DB — regions 테이블과 works 새 컬럼

**Files:**
- Create: `supabase/migrations/20261213000001_portfolio_details.sql`
- Create: `tests/integration/rls-portfolio-details.test.ts`

**Interfaces:**
- Produces (DB):
  - `public.regions(code text pk, sido text, name text, lat double precision, lng double precision, sort_order int)` — 서울 25 + 경기 31 + 인천 10 = 66행. 코드 규칙: `seoul-<구>`, `gg-<시군>`, `ic-<구군>` 로마자 소문자 (예: `seoul-gangnam`, `gg-suwon`, `gg-hwaseong`, `ic-yeonsu`). 좌표는 시·군·구청 소재지 근사값.
  - `works.region_code text null references regions(code)`
  - `works.status text not null default 'completed' check (status in ('in_progress','completed'))`
  - `works.started_on date null`
  - `works.scale text null check (char_length(scale) <= 40)`
  - `works.client_type text null check (client_type in ('individual','company','public'))`
  - `works.summary text null check (char_length(summary) <= 300)`
  - `works.is_featured boolean not null default false`
  - check `works_in_progress_no_completed`: `status <> 'in_progress' or completed_on is null`
  - check `works_dates_order`: `started_on is null or completed_on is null or started_on <= completed_on`
  - index `works_region_idx on works(region_code)`
- GRANT: `authenticated` insert/update 컬럼 목록 = 기존 6개(`category_slug, title, location, completed_on, is_published, sort_order`) + `region_code, status, started_on, scale, client_type, summary, is_featured`. `regions`: RLS on, select 정책 `to anon, authenticated using (true)`, `revoke all ... from anon, authenticated` 후 `grant select`.

- [ ] **Step 1: Write the failing integration tests** (`tests/integration/rls-portfolio-details.test.ts`, 기존 `rls-works.test.ts`의 `createTestUser`·`serviceClient`·`anonClient`·`FIXTURE_PREFIX` 패턴)

```ts
it("regions has 66 rows readable by anon", async () => {
  const { data, error } = await anon.from("regions").select("code, sido, name, lat, lng");
  expect(error).toBeNull();
  expect(data).toHaveLength(66);
  expect(new Set(data!.map((r) => r.sido))).toEqual(new Set(["서울특별시", "경기도", "인천광역시"]));
});
it("nobody but migrations writes regions", async () => {
  for (const c of [anon, owner.client, demo.client]) {
    const r = await c.from("regions").insert({ code: "x-test", sido: "경기도", name: "x", lat: 0, lng: 0, sort_order: 999 });
    expect(r.error?.code).toBe("42501");
  }
});
it("owner writes every new column", async () => { /* insert with region_code 'gg-suwon', status 'in_progress', started_on '2026-04-01', scale '연면적 약 330㎡', client_type 'company', summary '...', is_featured true → no error, values read back */ });
it("rejects in_progress with completed_on", async () => { /* code 23514 */ });
it("rejects started_on after completed_on", async () => { /* code 23514 */ });
it("rejects unknown region_code", async () => { /* code 23503 */ });
it("rejects scale over 40 chars and summary over 300", async () => { /* 23514 each */ });
it("demo cannot change new columns of a seed work", async () => { /* demo.update({ summary: 'x' }).eq('id', seedWorkId) → 0 rows */ });
it("defaults: status completed, is_featured false", async () => {});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx supabase start && npm run env:test && npx supabase db reset && npm run seed:local && npm run test:int -- rls-portfolio-details`
Expected: FAIL (`relation "public.regions" does not exist`).

- [ ] **Step 3: Write the migration** with the DDL, 66 region rows, checks, index, grants and policies listed above. Header comment: stage 5, location kept until the follow-up drop.

- [ ] **Step 4: Run to verify they pass, and the existing suite still passes**

Run: `npx supabase db reset && npm run seed:local && npm run test:int`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261213000001_portfolio_details.sql tests/integration/rls-portfolio-details.test.ts
git commit -m "feat(db): Add regions and work detail columns"
```

---

### Task 2: 시드 — 상세 필드 형식, id를 유지하는 reseed, SQL 생성기

**Files:**
- Create: `lib/seed/workDetails.ts`, `scripts/gen-work-details-sql.ts`, `supabase/migrations/20261213000002_reseed_upsert.sql`, `supabase/seed/work-details.json` (이 Task에서는 3개 행만; Task 3에서 93개로 채움)
- Modify: `lib/seed/mapWorks.ts`, `scripts/seed.ts`
- Test: `tests/unit/workDetails.test.ts`, `tests/unit/mapWorks.test.ts`, `tests/integration/seed.test.ts`

**Interfaces:**
- Consumes: Task 1 컬럼.
- Produces:
  - `type WorkDetail = { legacy_id: number; title: string; region_code: string; status: "in_progress" | "completed"; started_on: string; completed_on: string | null; scale: string; client_type: "individual" | "company" | "public"; summary: string; is_featured: boolean }`
  - `workDetailSchema` (Zod, 같은 규칙 + 제목 ≤ 80, 날짜 `YYYY-MM-DD`, in_progress ⇒ completed_on null, started_on ≤ completed_on, 식별 정보 금지: 숫자-숫자 번지 패턴 `/\d+-\d+/`, 전화 패턴 `/\d{2,3}-\d{3,4}-\d{4}/`, "번지", "호수" 포함 거부)
  - `parseWorkDetails(raw: unknown): WorkDetail[]` (legacy_id 중복 거부)
  - `buildWorkDetailsSql(details: WorkDetail[]): string` — 결정적 출력(legacy_id 오름차순). 문장 형태:
    ```sql
    update public.works w set
      title = coalesce(w.title, d.title),
      region_code = coalesce(w.region_code, d.region_code),
      started_on = coalesce(w.started_on, d.started_on),
      completed_on = case when d.status = 'in_progress' then w.completed_on else coalesce(w.completed_on, d.completed_on) end,
      status = case when w.status = 'completed' and w.completed_on is null then d.status else w.status end,
      scale = coalesce(w.scale, d.scale), client_type = coalesce(w.client_type, d.client_type),
      summary = coalesce(w.summary, d.summary),
      is_featured = w.is_featured or d.is_featured
    from (values (...), ...) as d(legacy_id, title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured)
    where w.legacy_id = d.legacy_id and w.is_seed;
    ```
    (값 리터럴은 `'` 이스케이프, 날짜는 `::date`, null은 `null`). status를 in_progress로 바꾸는 행은 같은 행의 기존 completed_on이 null일 때만 바뀌므로 check 위반이 없다.
  - `mapWorks(entries, categories, details?: WorkDetail[])` — `WorkSeedRow`에 상세 필드 추가(없는 legacy_id는 null/기본값). 상세가 있는데 시드 목록에 없는 legacy_id면 throw.
  - `reseed_public_content(p_works jsonb, p_images jsonb, p_faqs jsonb)` 시그니처 유지, 본문 변경: `insert ... on conflict (legacy_id) do update set` 모든 시드 필드(상세 필드 포함, 시드가 원본이므로 덮어씀); 시드 목록에 없는 `is_seed` 행만 delete; 시드 실적의 `work_images`는 delete 후 다시 insert; faqs는 기존대로. `revoke/grant`는 기존과 같게.

- [ ] **Step 1: Write failing unit tests** (`tests/unit/workDetails.test.ts`)

```ts
it("rejects in_progress with completed_on", ...);
it("rejects started_on after completed_on", ...);
it("rejects address- or phone-like text in title/summary", () => {
  for (const bad of ["수원시 123-45 창고", "문의 010-1234-5678", "OO번지 주택"]) expect(() => parseWorkDetails([{ ...valid, summary: bad }])).toThrow();
});
it("rejects duplicate legacy_id", ...);
it("buildWorkDetailsSql is deterministic and escapes quotes", () => {
  const sql = buildWorkDetailsSql([{ ...valid, title: "O'Brien 창고" }]);
  expect(sql).toContain("'O''Brien 창고'");
  expect(buildWorkDetailsSql([b, a])).toBe(buildWorkDetailsSql([a, b]));
});
```
`tests/unit/mapWorks.test.ts`에 추가: 상세가 합쳐짐 / 상세 없는 행은 `status: "completed"`, 나머지 null / 목록에 없는 legacy_id 상세 → throw.

- [ ] **Step 2: Write failing integration tests** (`tests/integration/seed.test.ts`에 추가)

```ts
it("re-seeding keeps work ids", async () => {
  await seedDatabase(admin);
  const before = await idsByLegacy();   // Map<legacy_id, id>
  await seedDatabase(admin);
  expect(await idsByLegacy()).toEqual(before);
});
it("seeded works carry their details", async () => { /* legacy_id from work-details.json → title/region_code/status equal */ });
```
기존 "is atomic" 테스트(중복 legacy_id → 실패, 행 수 그대로)는 유지되어야 한다.

- [ ] **Step 3: Run to verify they fail**

Run: `npm run test:unit -- workDetails mapWorks` and `npm run test:int -- seed`
Expected: FAIL.

- [ ] **Step 4: Implement** `lib/seed/workDetails.ts`, `mapWorks` 변경, `scripts/seed.ts`에서 `work-details.json`을 읽어 `mapWorks`에 넘김, 마이그레이션 2 작성, `work-details.json`에 실제 legacy_id 3개(서로 다른 분야, 하나는 in_progress) 작성.

- [ ] **Step 5: Implement `scripts/gen-work-details-sql.ts`**: `supabase/seed/work-details.json` → `parseWorkDetails` → `buildWorkDetailsSql` → `supabase/migrations/20261213000003_seed_work_details.sql`(헤더 주석: "생성 파일 — npx tsx scripts/gen-work-details-sql.ts로만 수정"). `tests/unit/workDetails.test.ts`에 추가: 파일 내용 === `buildWorkDetailsSql(parseWorkDetails(json))`.

- [ ] **Step 6: Run to verify all pass**

Run: `npx tsx scripts/gen-work-details-sql.ts && npx supabase db reset && npm run seed:local && npm run test:unit && npm run test:int`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add lib/seed scripts supabase tests
git commit -m "feat(seed): Keep work ids on reseed and add work details"
```

---

### Task 3: 데모 정보 93개 작성

**Files:**
- Modify: `supabase/seed/work-details.json`, `supabase/migrations/20261213000003_seed_work_details.sql` (생성)
- Test: `tests/unit/workDetails.test.ts`

**Interfaces:**
- Consumes: Task 2 `WorkDetail`, `parseWorkDetails`, 생성 스크립트.

- [ ] **Step 1: Write the failing test** (실제 파일 검증)

```ts
const details = parseWorkDetails(JSON.parse(readFileSync("supabase/seed/work-details.json", "utf8")));
const works = JSON.parse(readFileSync("supabase/seed/works.json", "utf8"));
it("covers every seed work", () => expect(details.map((d) => d.legacy_id).sort()).toEqual(works.map((w) => w.id).sort()));
it("has 5-6 in_progress, all the newest", () => { /* in_progress ids are the top-N legacy_ids */ });
it("has 6 featured works in 6 different... ", () => { /* exactly 6 featured; categories: every category at least once */ });
it("spreads over 12-15 regions", () => { /* distinct region_code count in [12, 15]; every code exists in the 66-row list exported from the migration test fixture or regex /^(seoul|gg|ic)-[a-z]+$/ */ });
it("completed years span 2019-2026 and newer legacy_id never has an older completed year", ...);
```
featured는 정확히 6개이며 분야는 5개이므로 "모든 분야가 최소 1번".

- [ ] **Step 2: Run to verify it fails** — `npm run test:unit -- workDetails` → FAIL (3 rows only).

- [ ] **Step 3: Write the 93 entries.** 각 실적의 `public/images/portfolio/<legacy_id>_s.webp`를 실제로 열어 보고, 사진과 모순되지 않는 제목·소개를 쓴다(분야의 일반 표현, 건축주 이름·상호·번지 금지). 지역은 경기 남부 위주 12~15개 코드, 연도는 legacy_id 순서와 일치, 최신 5~6개는 `in_progress`(2026년 착공, completed_on null), 대표 6개.

- [ ] **Step 4: Generate SQL and verify** — `npx tsx scripts/gen-work-details-sql.ts && npm run test:unit -- workDetails && npx supabase db reset && npm run seed:local && npm run test:int -- seed`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/seed/work-details.json supabase/migrations/20261213000003_seed_work_details.sql tests/unit/workDetails.test.ts
git commit -m "feat(seed): Add demo details for all seed works"
```

---

### Task 4: 공개 데이터 계층과 순수 함수

**Files:**
- Modify: `lib/data/types.ts`, `lib/data/queries.ts`, `lib/data/index.ts`
- Create: `lib/portfolio/filters.ts`, `lib/portfolio/regions.ts`, `lib/portfolio/format.ts`
- Test: `tests/unit/portfolioFilters.test.ts`, `tests/unit/portfolioFormat.test.ts`, `tests/integration/data.test.ts`

**Interfaces:**
- Consumes: Task 1 스키마.
- Produces:
  ```ts
  // lib/data/types.ts
  export type WorkStatus = "in_progress" | "completed";
  export type ClientType = "individual" | "company" | "public";
  export type Region = { code: string; sido: string; name: string; lat: number; lng: number };
  export type Work = {
    id: number; category: string; categoryLabel: string; title: string | null;
    coverUrl: string; images: { url: string; thumbUrl: string }[];
    region: Region | null; status: WorkStatus; startedOn: string | null; completedOn: string | null;
    scale: string | null; clientType: ClientType | null; summary: string | null; isFeatured: boolean;
  };
  // TAGS gains regions: "regions"
  // lib/data/index.ts
  export async function getRegions(): Promise<Region[]>   // "use cache", cacheTag(TAGS.regions)
  // lib/data/queries.ts
  export function fetchRegions(client): Promise<Fetched<Region>>  // order sort_order
  // fetchWorks select adds: region_code, status, started_on, completed_on, scale, client_type, summary, is_featured, regions(code, sido, name, lat, lng)

  // lib/portfolio/filters.ts
  export type PortfolioFilters = { cat: string | "all"; q: string; year: number | null; status: WorkStatus | "all"; view: "list" | "map" };
  export const DEFAULT_FILTERS: PortfolioFilters;
  export function parseFilters(sp: Record<string, string | string[] | undefined>, ctx: { categories: string[]; years: number[] }): PortfolioFilters;
  export function toSearch(f: PortfolioFilters): string;   // "" or "?cat=..&q=..&year=..&status=..&view=map", defaults omitted, that key order
  export function applyFilters(works: Work[], f: PortfolioFilters): Work[];  // ignores view
  export function workYears(works: Work[]): number[];       // completed years, desc, unique
  export function normalize(s: string): string;             // lowercase, strip all whitespace
  // lib/portfolio/regions.ts
  export type RegionGroup = { region: Region; works: Work[]; inProgress: number };
  export function groupByRegion(works: Work[]): RegionGroup[];  // works without region skipped; sort count desc, then region.code
  // lib/portfolio/format.ts
  export function workTitle(w: Pick<Work, "id" | "title" | "categoryLabel">): string;  // title ?? `${categoryLabel} 시공 사례 #${id}`
  export function formatPeriod(w: Pick<Work, "status" | "startedOn" | "completedOn">): string | null;
  export const CLIENT_LABEL: Record<ClientType, string>;    // 개인 / 법인 / 공공
  export const STATUS_LABEL: Record<WorkStatus, string>;    // 진행중 / 준공
  export function regionLabel(r: Region): string;           // `${sido} ${name}`
  export function neighbors(works: Work[], id: number): { prev: Work | null; next: Work | null };  // same category, list order
  ```
  `formatPeriod`: 착공+준공 → `"2023.03 ~ 2023.08"`, 진행중+착공 → `"2026.04 ~ 진행중"`, 준공만 → `"2023.08"`, 진행중+착공 없음 → `"진행중"`, 둘 다 없음 → `null`.
  검색 대상: `workTitle`, `region.name`, `summary`, `categoryLabel` — `normalize` 후 `includes`(정규식 사용 금지).
  `year` 필터는 `completedOn` 연도와 일치하는 실적만(진행중 제외). `parseFilters`: 모르는 cat/status/view/year → 기본값, `q`는 trim·최대 50자.

- [ ] **Step 1: Write failing unit tests** — 위 규칙 각각 + Review Focus 1·2·4:

```ts
it("matches literally, ignoring spaces and case", () => {
  expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: "수원 시" }).map((w) => w.id)).toEqual([suwonId]);
  expect(() => applyFilters(ws, { ...DEFAULT_FILTERS, q: "(주" })).not.toThrow();
  expect(applyFilters(ws, { ...DEFAULT_FILTERS, q: "peb" })).toHaveLength(1); // title "PEB 창고"
});
it("ignores bad params", () => expect(parseFilters({ year: "abc", status: "foo", view: "3d", cat: "x" }, ctx)).toEqual(DEFAULT_FILTERS));
it("in_progress + year gives 0", () => expect(applyFilters(ws, { ...DEFAULT_FILTERS, status: "in_progress", year: 2024 })).toEqual([]));
it("toSearch round-trips and omits defaults", () => { expect(toSearch(DEFAULT_FILTERS)).toBe(""); /* parse(toSearch(f)) == f */ });
it("workTitle falls back", () => expect(workTitle({ id: 7, title: null, categoryLabel: "방수 · 바닥" })).toBe("방수 · 바닥 시공 사례 #7"));
it("groupByRegion skips works without region and counts in_progress", ...);
it("neighbors stay within the category", ...);
```

- [ ] **Step 2: Write failing integration test** (`tests/integration/data.test.ts`에 추가): `fetchWorks(anon)` 결과의 시드 실적에 `region.name`, `status`가 채워짐; `fetchRegions(anon)` 66개.

- [ ] **Step 3: Run to verify they fail** — `npm run test:unit -- portfolio` / `npm run test:int -- data` → FAIL.

- [ ] **Step 4: Implement** the types, queries, getters and the three `lib/portfolio` modules. `PortfolioList.tsx`, `WorkViewer.tsx`, 메인 페이지가 새 `Work` 타입으로 깨지지 않게 최소 수정(타입만).

- [ ] **Step 5: Verify** — `npm run typecheck && npm run test:unit && npm run test:int` → PASS.

- [ ] **Step 6: Commit** — `git commit -m "feat(data): Load work details and add portfolio filters"`

---

### Task 5: 관리자 — 새 필드 입력

**Files:**
- Modify: `lib/works/schema.ts`, `lib/admin/works.ts`, `app/admin/(panel)/works/actions.ts`, `app/admin/(panel)/works/new/page.tsx`, `app/admin/(panel)/works/[id]/page.tsx`, `components/admin/WorkForm.tsx`, `components/admin/WorkTable.tsx`, `styles/pages/_admin.scss`
- Test: `tests/unit/workSchema.test.ts`, `tests/unit/WorkForm.test.tsx`, `tests/unit/WorkTable.test.tsx`, `tests/unit/workActions.test.ts`, `tests/e2e/admin-works.spec.ts`

**Interfaces:**
- Consumes: Task 4 `Region`, `getRegions()`, `CLIENT_LABEL`, `STATUS_LABEL`.
- Produces:
  - `workInputSchema` 필드: `title, category_slug, region_code (빈 값 → null), status ("in_progress"|"completed", 기본 completed), started_on, completed_on (status가 in_progress면 null로 변환), scale (≤40, 빈 값 null), client_type (빈 값 null), summary (≤300, 빈 값 null), is_featured ("on" → true), is_published, sort_order`. `location` 제거. 착공 > 준공이면 `completed_on`에 "준공일은 착공일 이후여야 합니다." 
  - `AdminWork`에서 `location` 제거, `regionCode, status, startedOn, scale, clientType, summary, isFeatured` 추가.
  - `WorkForm` props에 `regions: Region[]` 추가. 지역 select는 `<optgroup label={sido}>`로 묶고 첫 옵션 "선택 안 함". 상태 라디오(준공/진행중), 진행중이면 준공일 input `disabled` + 값 비움. 소개 textarea에 `n/300` 표시.
  - actions 에러 매핑: `23503` → `fields.region_code = "지역을 다시 선택해 주세요."`, `23514` → `message = "입력값을 확인해 주세요."`.
  - `WorkTable`: 상태·지역·대표(★) 열 추가.

- [ ] **Step 1: Write failing tests** — schema(경계: scale 40/41자, summary 300/301자, in_progress에서 completed_on 무시, 착공>준공 오류), WorkForm(진행중 선택 시 준공일 disabled·비움, optgroup 3개, 글자 수 표시), workActions(23503 → region_code 필드 메시지), WorkTable(진행중 배지·★ 표시), e2e admin-works(owner가 새 실적에 지역·상태·소개·대표 저장 → 편집 화면에 값 유지).
- [ ] **Step 2: Run to verify they fail** — `npm run test:unit -- work` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** — `npm run typecheck && npm run lint && npm run test:unit && npm run test:e2e -- admin-works` (로컬 env export 후) → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(admin): Edit work status, region and details"`

---

### Task 6: 실적 목록 — 검색·필터·카드

**Files:**
- Modify: `app/(site)/portfolio/page.tsx`, `components/portfolio/PortfolioList.tsx`, `styles/pages/_portfolio.scss`
- Create: `components/portfolio/PortfolioFilters.tsx`, `components/portfolio/WorkCard.tsx`
- Delete use: `lib/portfolio/category.ts`의 `parseCategory`는 `parseFilters`로 대체(파일과 `tests/unit/category.test.ts` 제거)
- Test: `tests/unit/PortfolioList.test.tsx`, `tests/e2e/portfolio.spec.ts`

**Interfaces:**
- Consumes: Task 4 `parseFilters`, `toSearch`, `applyFilters`, `workYears`, `workTitle`, `STATUS_LABEL`.
- Produces:
  - `PortfolioList({ works, categories, regions, initial }: { works: Work[]; categories: Category[]; regions: Region[]; initial: PortfolioFilters })` — 상태 하나(`PortfolioFilters`)로 관리, 바뀔 때 `history.replaceState(null, "", pathname + toSearch(f))`, 필터가 바뀌면 `shown`을 12로.
  - `WorkCard({ work }: { work: Work })` — `<Link href={`/portfolio/${work.id}`}>`, 사진, 분야, `workTitle`, `"{region.name} · {연도}"`(있는 것만), 진행중 배지.
  - `PortfolioFilters` — 검색 input(`type="search"`, label "실적 검색"), 연도 select(label "준공 연도", "전체 연도" + `workYears`), 상태 버튼 그룹(전체/진행중/준공, `aria-pressed`), 보기 전환(목록/지도, `aria-pressed`). 검색어 입력은 200ms 디바운스.
  - 건수 `<p className="work__count" aria-live="polite">`, 0건이면 "조건에 맞는 실적이 없습니다" + `필터 초기화` 버튼(`DEFAULT_FILTERS`, 분야는 유지하지 않음).
  - 목록에서 `WorkViewer` 제거(상세로 이동, Task 8).
  - `view === "map"`이면 목록 대신 `<PortfolioMapView>`(Task 7) 자리 — 이 Task에서는 자리만 두고 `view=map` 버튼은 Task 7에서 연결.

- [ ] **Step 1: Write failing tests** — unit: 검색 입력 → 건수 변화와 URL(`replaceState` 호출 인자에 `q=`), 0건 → 초기화 버튼이 전체로 복구, 카드 링크 href `/portfolio/{id}`. e2e(기존 파일 수정): 기존 탭·더보기·`?cat=` 테스트 유지, 뷰어 테스트는 Task 8 상세로 이동, 추가 — `?q=수원` 새로고침 후 유지, `?status=in_progress&year=2024` → 0건 + 초기화, `?year=abc&status=foo` → 전체 건수.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.** `page.tsx`는 `getWorks()`, `getCategories()`, `getRegions()`, `searchParams`로 `parseFilters` 후 `initial` 전달(`key`는 `toSearch(initial)`).
- [ ] **Step 4: Verify** — `npm run typecheck && npm run test:unit && npm run test:e2e -- portfolio` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(portfolio): Add search, year and status filters"`

---

### Task 7: 지도 보기

**Files:**
- Create: `components/portfolio/PortfolioMapView.tsx`, `components/portfolio/RegionList.tsx`, `components/portfolio/RegionMap.tsx`
- Modify: `components/portfolio/PortfolioList.tsx`, `styles/pages/_portfolio.scss`
- Test: `tests/unit/RegionList.test.tsx`, `tests/unit/PortfolioMapView.test.tsx`, `tests/e2e/portfolio.spec.ts`

**Interfaces:**
- Consumes: Task 4 `groupByRegion`, `RegionGroup`; Task 6 `WorkCard`; `lib/loadScript`, `NEXT_PUBLIC_KAKAO_MAP_KEY` / `NEXT_PUBLIC_NAVER_MAP_KEY` (기존 `LocationMap`과 같은 env).
- Produces:
  - `PortfolioMapView({ works }: { works: Work[] })` — 필터를 거친 실적을 받아 `groupByRegion`, 선택 지역 상태, 왼쪽(데스크톱)/위(모바일) `RegionMap`, 옆/아래 `RegionList`, 선택 지역의 `WorkCard` 목록. 지역이 하나도 없으면 "지도에 표시할 실적이 없습니다".
  - `RegionList({ groups, selected, onSelect })` — 버튼 목록 "수원시 12"(진행중 있으면 "진행중 2" 배지), `aria-pressed`. 키보드 사용자의 주 경로.
  - `RegionMap({ groups, selected, onSelect })` — `next/dynamic(..., { ssr: false })`로 `PortfolioMapView`에서만 import. SDK를 `loadScript`로 불러와 지역 중심에 커스텀 오버레이 핀(`이름 + 건수`, 진행중 포함 지역은 색 구분), 모든 핀이 보이게 bounds 맞춤, 핀 클릭 → `onSelect(code)`. 키가 없거나 로드·인증 실패 → 지도 자리에 "지도를 불러오지 못했습니다. 아래 지역 목록을 이용해 주세요." (기본 SDK는 운영 Vercel에 설정된 키를 확인해 정한다. 기존 `LocationMap`의 로드·인증 실패 처리 방식을 따른다.)
  - 범례: 준공 / 진행중 포함.

- [ ] **Step 1: Write failing tests** — unit: `RegionList` 선택 → `onSelect`·`aria-pressed`; `PortfolioMapView`에 키 env 없음 → 안내 문구 + 지역 목록 동작, 지역 선택 → 그 지역 카드만. e2e(CI에는 지도 키가 없음): `?view=map` → 안내 문구, 지역 버튼 클릭 → 카드 표시, 카드 → 상세 URL; `/portfolio`(목록)에서 지도 SDK 요청이 없음(`page.on("request")`로 `dapi.kakao.com`·`oapi.map.naver.com` 미발생 확인).
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement** and wire the 보기 전환 buttons in `PortfolioFilters`.
- [ ] **Step 4: Verify** — `npm run typecheck && npm run test:unit && npm run test:e2e -- portfolio` → PASS. 로컬에서 `.env.test.local`에 지도 키가 있다면 수동으로 핀 확인(없으면 건너뛰고 보고).
- [ ] **Step 5: Commit** — `git commit -m "feat(portfolio): Add region map view"`

---

### Task 8: 실적 상세 페이지와 사이트맵

**Files:**
- Create: `app/(site)/portfolio/[id]/page.tsx`, `components/portfolio/WorkDetail.tsx`
- Modify: `components/portfolio/WorkViewer.tsx`(단일 실적의 사진들을 받도록), `app/sitemap.ts`, `styles/pages/_portfolio.scss`
- Test: `tests/unit/WorkDetail.test.tsx`, `tests/unit/seo.test.ts`, `tests/e2e/portfolio-detail.spec.ts`

**Interfaces:**
- Consumes: Task 4 `getWorks`, `workTitle`, `formatPeriod`, `regionLabel`, `CLIENT_LABEL`, `STATUS_LABEL`, `neighbors`.
- Produces:
  - 페이지: `params.id`가 `/^[1-9]\d{0,9}$/`가 아니면 `notFound()`; `getWorks()`에서 찾고 없으면 `notFound()`(비공개·데모는 `getWorks()`에 없음). `generateMetadata`: title = `workTitle`, description = `summary ?? "{분야} 시공 사례"`, openGraph image = `coverUrl`. 정적 생성 여부는 구현자 판단.
  - `WorkDetail({ work, prev, next })` — 서브 비주얼(커버), 분야·상태 배지, `h1` = `workTitle`, 소개, "공사 정보" `<dl>`(분야/지역/공사기간/규모/건축주 — 값 없는 행 숨김), 사진 2장 이상이면 그리드(클릭 → 뷰어), 1장이면 그리드 없이 커버 클릭 → 뷰어, 이전/목록으로/다음(`/portfolio`), "비슷한 공사 견적문의" → `/contact`.
  - `WorkViewer({ images, title, index, onClose })` — 기존 포커스 트랩·Esc·화살표 동작 유지.
  - `sitemap()`이 async가 되어 공개 실적 `${SITE_URL}/portfolio/${id}`를 기존 9개 뒤에 추가.

- [ ] **Step 1: Write failing tests** — unit: 빈 값 행 숨김, 진행중 기간 "2026.04 ~ 진행중", 사진 1장일 때 그리드 없음. seo: sitemap에 기존 9개 + 실적 URL(데이터 모듈 mock). e2e: 목록 카드 → 상세 h1·정보 표, 커버 클릭 → 뷰어 → Esc로 닫히고 포커스 복귀, 다음 → 같은 분야, `/portfolio/abc`·`/portfolio/0`·`/portfolio/99999999` → 404, 비공개 실적 id(테스트에서 service role로 만든 비공개 실적) → 404.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** — `npm run typecheck && npm run test:unit && npm run build`(로컬 env) `&& npm run test:e2e -- portfolio` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(portfolio): Add work detail page"`

---

### Task 9: 메인 대표 실적

**Files:**
- Modify: `app/(site)/page.tsx`, `styles/pages/_main.scss`
- Create: `lib/portfolio/featured.ts`
- Test: `tests/unit/portfolioFormat.test.ts`(또는 `featured.test.ts`), `tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: Task 4 `Work`, `workTitle`, `regionLabel`.
- Produces: `featuredWorks(works: Work[], fallback = 8): Work[]` — `isFeatured`인 실적(목록 순서), 없으면 앞에서 8개.
  메인 슬라이드 카드: 분야·제목·`{region.name} · {연도}`, 링크 `/portfolio/{id}`, 기존 `AfterLoad` 유지, 섹션 제목 "대표 실적"(영문 라벨 `FEATURED WORKS`).

- [ ] **Step 1: Write failing tests** — `featuredWorks`(대표 있음 → 대표만, 없음 → 8개); e2e: 메인 첫 카드 링크가 `/portfolio/\d+`이고 클릭 시 상세 h1 표시.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify** — `npm run test:unit && npm run test:e2e -- pages` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(main): Show featured works"`

---

### Task 10: 마무리 — 전체 검증, Lighthouse, README

**Files:**
- Modify: `README.md`, `scripts/lighthouse.mjs`(PAGES에 대표 상세 1개 추가, 예: 첫 대표 실적 id)

- [ ] **Step 1: Full suite** — `npm run lint && npm run typecheck && npm run test:unit && npm run test:int && npm run build && npm run test:e2e` (로컬 env) → 모두 PASS.
- [ ] **Step 2: Lighthouse (로컬 production build)** — 기존 README의 측정 방법으로 `/`, `/portfolio`, 상세 1개 모바일 3회 중앙값. 기준: `/portfolio` 성능 ≥ 94·접근성 100(기존 수치), 상세 접근성 100. 떨어지면 원인을 고치거나 수치와 원인을 보고.
- [ ] **Step 3: README** — 기능 목록에 상세·필터·지도·대표 실적, "실적 제목·지역·기간 등은 데모 데이터" 문구, 배포 순서(아래), `location` 후속 삭제 예정.
- [ ] **Step 4: Commit** — `git commit -m "docs: Describe portfolio upgrade"`
- [ ] **Step 5: 사용자에게 배포 순서 안내 (실행은 사용자)** — ① `npx supabase db push --remote`(마이그레이션 000001–000003) ② PR 병합 ③ `reset.yml` 실행 ④ 운영 확인(상세·필터·지도, 데모 계정으로 새 필드 저장 후 공개 사이트에 안 나오는지).

---

### Task 11 (병합·배포 후, 별도 PR): `location` 컬럼 삭제

**Files:**
- Create: `supabase/migrations/20261213000004_drop_work_location.sql`
- Modify: `tests/integration/rls-works.test.ts`(`workBase`에서 `location` 제거), `tests/integration/rls-portfolio-details.test.ts`

- [ ] **Step 1: 운영 값 확인 요청** — 사용자에게 Supabase 대시보드 SQL에서 `select count(*) from works where location is not null and not is_demo;` 실행을 부탁한다(자동 모드에서는 운영 자격 증명을 쓰지 않는다). **0이 아니면 멈추고 값을 사용자와 함께 보고 결정을 받는다.**
- [ ] **Step 2: Write failing test** — `authenticated`가 `location`을 쓰면 `42703`(컬럼 없음).
- [ ] **Step 3: Migration** — GRANT 목록 재설정(`location` 빼고 다시 grant), `alter table public.works drop column location;`
- [ ] **Step 4: Verify** — `npx supabase db reset && npm run seed:local && npm run test:int` → PASS.
- [ ] **Step 5: Commit, PR, 사용자 `db push` 후 병합.**
