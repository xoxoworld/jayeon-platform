# 4단계 FAQ · 사이트 설정 관리 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 관리자가 `/admin/faqs`에서 FAQ를, `/admin/settings`에서 메인 숫자 4개를 고치면 owner · staff의 변경은 `updateTag`로 공개 페이지에 즉시 반영되고, 데모 계정은 공개되지 않는 자기 사본만 고친다.

**Architecture:** `faqs` · `site_stats`에 `is_demo`를 두고 RLS가 역할별로 행을 나눈다(owner · staff ↔ 실제 행, demo ↔ 데모 사본, anon ↔ 공개된 실제 행). 두 행 이상을 바꾸는 동작(FAQ 순서 바꾸기, 숫자 일괄 저장)은 `security invoker` DB 함수 하나의 트랜잭션으로 처리해 RLS가 그대로 적용된다. 밤 초기화가 데모 사본을 지우고 실제 행을 복사해 다시 만든다.

**Tech Stack:** Next.js 16 (App Router, Server Actions, `updateTag`), Supabase (Postgres · RLS, `@supabase/ssr`), Zod 4, Vitest (unit: jsdom, integration: 로컬 Supabase), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-stage4-faq-settings-design.md`

**작업 브랜치:** `feat/stage4-faq-settings` (설계 문서 커밋 16087d8 위)

## Global Constraints

- 역할은 `owner` · `staff` · `demo`. DB에서는 `public.current_app_role()`로 읽는다.
- **데모의 FAQ · 숫자는 공개되지 않는다.** anon은 `not is_demo` 행만 읽는다(FAQ는 `is_published`도).
- 읽기 · 쓰기 구분: owner · staff는 `is_demo = false` 행만, demo는 `is_demo = true` 행만 읽고 고친다. 지금의 공개 정책(`anon, authenticated`)은 **`to anon`으로** 다시 만든다. 그대로 두면 demo가 실제 FAQ를 읽는다(정책은 OR).
- FAQ 삭제: owner(실제 행), demo(데모 행). staff는 불가.
- `site_stats`: 아무 역할도 insert · delete 불가. update 컬럼은 `label` · `value` · `suffix`만. 키는 `career` · `projects` · `fields` · `rehire` 고정.
- 한도(앱 상수와 SQL 값이 같아야 함): 데모 FAQ 행 **20개**(초기화 사본 포함).
- 검증: 질문 1–200자, 답변 1–2000자, 숫자 값 0–1,000,000 정수(DB check `value >= 0`도), 라벨 1–30자(줄바꿈 허용), 접미사 0–10자. 모두 앞뒤 공백 제거 후.
- 새 FAQ는 같은 구분의 `max(sort_order) + 1`(트리거). insert에 `sort_order` 컬럼 권한을 주지 않는다.
- **service role을 쓰지 않는다.** 관리자 쓰기는 `requireAdmin()`의 세션 클라이언트로만 한다. `serviceRoleIsolation.test.ts`가 그대로 통과해야 한다.
- owner · staff 변경이면 `updateTag(TAGS.faqs)` / `updateTag(TAGS.siteStats)`, demo 변경이면 부르지 않는다. 관리자 화면은 `revalidatePath("/admin/faqs")` / `revalidatePath("/admin/settings")`.
- RLS로 막힌 수정 · 삭제는 0건 결과다. 행 수를 확인해 아래 문구를 보여준다.
- 밤 초기화 시각은 03:00 KST.
- 화면 문구(정확히 이대로):

| 상황 | 문구 |
|---|---|
| staff가 FAQ 삭제 | `삭제 권한이 없습니다 (DB 권한으로 차단됨)` |
| 데모 FAQ 20개 초과 | `데모 FAQ는 20개까지 둘 수 있습니다. 매일 03:00에 초기화됩니다.` |
| 순서 바꾸기 실패(맨 위 · 맨 아래 포함) | `순서를 바꿀 수 없습니다.` |
| 입력 오류 | `입력값을 확인해 주세요.` |
| 그 밖의 저장 실패 | `저장하지 못했습니다.` |
| 숫자 저장 성공 | `저장했습니다.` |
| 데모 배너(두 화면) | `데모 계정의 FAQ와 숫자는 공개 사이트에 나가지 않고 매일 03:00(KST)에 되돌려집니다.` |

## Review Focus

1. **공개 정책을 `to anon`으로 바꾼 뒤 로그인 사용자가 공개 데이터를 읽는 곳**: 공개 페이지는 쿠키 없는 클라이언트로 읽으므로 영향이 없어야 한다. 관리자가 로그인한 브라우저로 `/contact/faq`와 메인을 열어도 실제 데이터가 보여야 한다. → Task 6 E2E `logged-in owner still sees public FAQ and stats`.
2. **숫자 일부만 저장**: 4개 중 하나가 검증에 실패하거나 RLS에 막히면 아무것도 바뀌지 않아야 한다(공개 메인에 반쯤 바뀐 숫자). → Task 2 `save_site_stats changes nothing when one key is refused`, Task 5 `rejects the whole form when one value is invalid`.
3. **라벨 줄바꿈**: 메인 화면은 `\n`으로 두 줄을 만든다. textarea의 `\r\n`은 `\n`으로 저장해야 한다. → Task 4 `normalizes CRLF in labels to LF`.
4. **맨 위에서 ↑, 맨 아래에서 ↓**: 이웃이 없으면 아무것도 바뀌지 않고 안내만 뜬다. → Task 1 `move_faq at the edge returns false and changes nothing`.
5. **비공개 FAQ 순서**: 비공개 FAQ도 순서 바꾸기의 이웃이 된다(관리자 목록 기준). 공개 페이지 순서는 공개된 것만의 상대 순서다. → Task 1 `move_faq swaps with an unpublished neighbour`.

---

## File Structure

| 파일 | 책임 |
|---|---|
| `supabase/migrations/20261212000001_faqs_admin.sql` | faqs `is_demo`, 트리거, 한도 함수, 컬럼 권한, RLS, `move_faq`, 데모 사본 최초 생성 |
| `supabase/migrations/20261212000002_site_stats_admin.sql` | site_stats `is_demo` · 기본키 · check, 컬럼 권한, RLS, `save_site_stats`, 데모 사본 최초 생성 |
| `supabase/migrations/20261212000003_reset_faqs_stats.sql` | `reset_demo_data`에 FAQ · 숫자 데모 사본 재생성 추가 |
| `lib/content/limits.ts` | `DEMO_FAQ_LIMIT`, 길이 · 값 한도 상수 |
| `lib/content/schema.ts` | `parseFaqForm`, `parseSiteStatsForm` (Zod) |
| `lib/admin/content.ts` | `listAdminFaqs`, `listAdminStats` |
| `app/admin/(panel)/faqs/actions.ts`, `page.tsx` | FAQ Action과 화면 |
| `app/admin/(panel)/settings/actions.ts`, `page.tsx` | 숫자 Action과 화면 |
| `components/admin/FaqTable.tsx`, `FaqForm.tsx`, `SiteStatsForm.tsx`, `DemoContentNotice.tsx` | UI |
| `components/admin/AdminHeader.tsx`, `scripts/seed.ts` | 메뉴 링크, upsert `onConflict` |

---

### Task 1: DB — FAQ 권한 · 순서 함수

**Files:**
- Create: `supabase/migrations/20261212000001_faqs_admin.sql`
- Create: `tests/integration/rls-faqs.test.ts`
- Modify: `tests/integration/rls-public.test.ts` (필요하면 기대값만)

**Interfaces:**
- Produces (DB):
  - `faqs.is_demo boolean not null default false`
  - 트리거 `faqs_set_scope` (before insert): `new.is_demo := coalesce(current_app_role() = 'demo', false)`; `new.sort_order := coalesce((select max(sort_order) from faqs where is_demo = new.is_demo), -1) + 1`. 단 `current_app_role()`이 null(service role · 시드)이면 두 값 모두 건드리지 않는다(시드 · 초기화가 직접 값을 넣는다).
  - `public.demo_faq_allowed() returns boolean`: demo가 아니면 true, demo면 `count(is_demo faqs) < 20`. `security definer`, `set search_path = ''`, `authenticated` · `service_role`만 execute.
  - `public.move_faq(p_id bigint, p_direction text) returns boolean` (`security invoker`, `set search_path = ''`): `p_direction in ('up','down')`. 대상 행과, RLS로 보이는 행 중 같은 `is_demo`에서 `(sort_order, id)` 순서상 바로 위/아래 행의 `sort_order`를 맞바꾼다. 이웃이 없거나 두 update 중 하나라도 0행이면 아무것도 바꾸지 않고 false(예외를 던져 되돌리거나, 먼저 둘 다 수정 가능한지 확인). 성공이면 true. `authenticated`만 execute.
  - 컬럼 권한(`authenticated`): `revoke all on faqs from authenticated` 후 `select`; `insert (question, answer, is_published)`; `update (question, answer, sort_order, is_published)`; `delete`.
  - 정책: 기존 `published faqs are public`을 지우고 `to anon using (is_published and not is_demo)`로 다시 만든다. 관리자 select · update `using ((current_app_role() in ('owner','staff') and not is_demo) or (current_app_role() = 'demo' and is_demo))`(update는 같은 `with check`). insert `with check (current_app_role() is not null and demo_faq_allowed())`. delete `using ((current_app_role() = 'owner' and not is_demo) or (current_app_role() = 'demo' and is_demo))`.
  - 데이터: 지금 있는 실제 FAQ를 복사해 데모 사본을 만든다(`is_demo = true`, `is_seed = false`, `question` · `answer` · `sort_order` · `is_published` 그대로).

- [ ] **Step 1: 실패하는 통합 테스트 작성** — `rls-works.test.ts`처럼 `createTestUser`로 owner · staff · demo · nobody를 만든다. 테스트가 만든 FAQ의 질문은 `${TAG}`로 시작하고, `afterAll`에서 service role로 지운다. 실제 · 데모 행이 이미 있으니(시드 + 사본) 개수를 고정하지 말고 `TAG` 행이나 `is_demo` 값으로 확인한다.
  - `anon sees no demo faqs`: anon `select is_demo` 결과에 true가 없음
  - `demo reads only demo faqs; owner and staff read only real faqs`
  - `client-sent is_demo or sort_order is refused`: demo insert에 `is_demo: false` → 오류(`42501`), `sort_order: 0` → 오류
  - `new faq goes to the end of its own scope`: owner insert의 `sort_order` = insert 전 실제 행 최댓값 + 1, demo insert는 데모 행 최댓값 + 1
  - `demo cannot update a real faq` (`.select()` 결과 `[]`, demo가 id를 알아도), `owner cannot update a demo faq`
  - `staff cannot delete a faq` (`[]`), `owner can delete a real faq`, `demo can delete a demo faq`
  - `demo faq rows are limited to 20`: 데모 행 수를 20까지 채운 뒤 다음 insert `42501`. 끝나면 테스트가 만든 데모 행 삭제
  - `move_faq swaps sort_order with the neighbour in the same scope` (owner, TAG 행 2개를 맨 뒤에 만들어 확인)
  - `move_faq swaps with an unpublished neighbour`
  - `move_faq at the edge returns false and changes nothing`
  - `move_faq by demo on a real faq returns false and changes nothing`
  - `nobody (no profile) cannot insert faqs`
- [ ] **Step 2: 실패 확인** — `npx supabase start` 상태에서 `npm run test:int -- rls-faqs`. 기대: `is_demo` 열이 없다는 오류로 FAIL
- [ ] **Step 3: 마이그레이션 작성** — 위 Interfaces 그대로
- [ ] **Step 4: 통과 확인** — `npx supabase db reset` → `npm run seed:local` → `npm run test:int`. 기대: 새 테스트와 기존 `rls-public` · `seed` · `data` 모두 PASS. `rls-public`의 anon 쓰기 거부 기대는 그대로여야 한다
- [ ] **Step 5: 커밋** — `feat(db): Add FAQ admin permissions, demo copies and reordering`

### Task 2: DB — 숫자 권한 · 일괄 저장 함수

**Files:**
- Create: `supabase/migrations/20261212000002_site_stats_admin.sql`
- Create: `tests/integration/rls-site-stats.test.ts`
- Modify: `scripts/seed.ts:33` (`upsert(..., { onConflict: "key,is_demo" })`)

**Interfaces:**
- Produces (DB):
  - `site_stats.is_demo boolean not null default false`, 기본키 `(key, is_demo)`, check `value >= 0`
  - `public.save_site_stats(p_stats jsonb) returns void` (`security invoker`, `set search_path = ''`): `p_stats`는 `[{key, label, value, suffix}]`. 각 항목을 `update site_stats set label, value, suffix where key = … and is_demo = (current_app_role() = 'demo')`. 한 건이라도 0행이면 `raise exception using errcode = '42501'`(전부 되돌림). `authenticated`만 execute.
  - 컬럼 권한(`authenticated`): `revoke all` 후 `select`; `update (label, value, suffix)`.
  - 정책: 기존 `site stats are public`을 `to anon using (not is_demo)`로 다시 만든다. 관리자 select · update는 Task 1과 같은 구분 조건.
  - 데이터: 실제 행 4개를 복사해 데모 행 4개를 만든다.
- Consumes: 없음(Task 1과 독립)

- [ ] **Step 1: 실패하는 통합 테스트 작성** — `beforeAll`에서 실제 · 데모 행 값을 저장해 두고 `afterAll`에서 service role로 되돌린다(다른 테스트와 E2E가 시드 값을 기대한다).
  - `anon reads only the 4 real stats`
  - `demo reads and saves only demo stats; real stats unchanged`
  - `owner and staff save real stats; demo stats unchanged`
  - `save_site_stats changes nothing when one key is refused`: 존재하지 않는 키 하나를 섞으면 오류 `42501`, 나머지 키도 그대로
  - `nobody can insert or delete site_stats` (owner · demo 포함, insert 오류 · delete `[]`)
  - `value below zero is rejected` (check 위반 `23514`)
  - `seed upsert keeps demo rows` — `scripts/seed.ts`의 `seedDatabase`를 service client로 다시 실행해도 데모 행 4개가 남는다
- [ ] **Step 2: 실패 확인** — `npm run test:int -- rls-site-stats`. 기대: FAIL
- [ ] **Step 3: 마이그레이션 작성 · `seed.ts` 수정**
- [ ] **Step 4: 통과 확인** — `npx supabase db reset` → `npm run seed:local` → `npm run test:int`. 기대: 전부 PASS
- [ ] **Step 5: 커밋** — `feat(db): Add site stats admin permissions and atomic save`

### Task 3: DB — 밤 초기화에 데모 사본 재생성

**Files:**
- Create: `supabase/migrations/20261212000003_reset_faqs_stats.sql` (`reset_demo_data(jsonb, uuid)`를 `20261211000004`의 본문 + 아래 추가로 `create or replace`, 같은 시그니처 · 같은 grant)
- Modify: `tests/integration/reset.test.ts`

**Interfaces:**
- Consumes: Task 1 · 2의 `is_demo` 열
- Produces: `reset_demo_data` 끝에 `delete from faqs where is_demo` → 실제 FAQ 복사(Task 1 데이터 단계와 같은 열), `delete from site_stats where is_demo` → 실제 숫자 복사.

- [ ] **Step 1: 실패하는 테스트 추가** — `reset.test.ts`에
  - `reset rebuilds demo faqs from real faqs`: demo가 FAQ 하나를 지우고 하나를 추가한 뒤 `resetDemo` → 데모 행의 (question, answer, sort_order, is_published) 목록이 실제 행 목록과 같다
  - `reset rebuilds demo stats from real stats`: demo가 값을 바꾼 뒤 `resetDemo` → 데모 행이 실제 행과 같다. 실제 행은 그대로
  - `reset keeps owner-created faqs`
- [ ] **Step 2: 실패 확인** — `npm run test:int -- reset`. 기대: 새 테스트 FAIL
- [ ] **Step 3: 마이그레이션 작성**
- [ ] **Step 4: 통과 확인** — `npx supabase db reset` → `npm run seed:local` → `npm run test:int`. 기대: 전부 PASS
- [ ] **Step 5: 커밋** — `feat(db): Rebuild demo FAQ and stats copies in the nightly reset`

### Task 4: 검증 스키마 · 관리자 조회

**Files:**
- Create: `lib/content/limits.ts`, `lib/content/schema.ts`, `lib/admin/content.ts`
- Test: `tests/unit/contentSchema.test.ts`

**Interfaces:**
- Produces:
  - `lib/content/limits.ts`: `DEMO_FAQ_LIMIT = 20`, `FAQ_QUESTION_MAX = 200`, `FAQ_ANSWER_MAX = 2000`, `STAT_LABEL_MAX = 30`, `STAT_SUFFIX_MAX = 10`, `STAT_VALUE_MAX = 1_000_000`, `STAT_KEYS = ["career", "projects", "fields", "rehire"] as const`
  - `parseFaqForm(fd: FormData): SafeParseReturn<{ question: string; answer: string; is_published: boolean }>` — 필드 `question` · `answer` · `is_published`(체크박스, 있으면 true)
  - `parseSiteStatsForm(fd: FormData): SafeParseReturn<SiteStatInput[]>` — 필드 이름 `${key}.label` · `${key}.value` · `${key}.suffix`, `STAT_KEYS` 4개 모두 필요. `type SiteStatInput = { key: StatKey; label: string; value: number; suffix: string }`. 라벨의 `\r\n` → `\n`
  - `lib/admin/content.ts`: `listAdminFaqs(supabase): Promise<AdminFaq[]>` (`id, question, answer, sort_order, is_published, is_demo`, `sort_order, id` 순), `listAdminStats(supabase): Promise<AdminStat[]>` (`key, label, value, suffix, is_demo`, `sort_order` 순). 둘 다 RLS에 맡기고 따로 거르지 않는다. 오류면 throw.
  - 오류 문구는 Zod 이슈 메시지로: `질문을 입력해 주세요.` / `질문은 200자까지 입력할 수 있습니다.` / `답변을 입력해 주세요.` / `답변은 2000자까지 입력할 수 있습니다.` / `라벨을 입력해 주세요.` / `라벨은 30자까지 입력할 수 있습니다.` / `0 이상 1,000,000 이하의 정수를 입력해 주세요.` / `접미사는 10자까지 입력할 수 있습니다.`

- [ ] **Step 1: 실패하는 단위 테스트 작성** — `accepts a valid faq and trims it`, `rejects an empty question and a 2001-char answer` (메시지 확인), `is_published is false when the checkbox is missing`, `parses all 4 stats`, `rejects the whole form when one value is invalid` (`-1`, `1.5`, `abc`, `1000001`), `rejects a missing key`, `normalizes CRLF in labels to LF`, `allows an empty suffix`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- contentSchema`. 기대: 모듈 없음 FAIL
- [ ] **Step 3: 구현** — `lib/works/schema.ts`와 같은 스타일
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npm run typecheck` 통과
- [ ] **Step 5: 커밋** — `feat: Add FAQ and site stats validation`

### Task 5: 관리자 화면 — FAQ · 사이트 설정

**Files:**
- Create: `app/admin/(panel)/faqs/actions.ts`, `app/admin/(panel)/faqs/page.tsx`, `app/admin/(panel)/settings/actions.ts`, `app/admin/(panel)/settings/page.tsx`
- Create: `components/admin/FaqTable.tsx`, `components/admin/FaqForm.tsx`, `components/admin/SiteStatsForm.tsx`, `components/admin/DemoContentNotice.tsx`
- Modify: `components/admin/AdminHeader.tsx` (시공실적 · 방문 예약 뒤에 `FAQ` → `/admin/faqs`, `사이트 설정` → `/admin/settings`)
- Test: `tests/unit/faqActions.test.ts`, `tests/unit/settingsActions.test.ts`, `tests/unit/FaqTable.test.tsx`, `tests/unit/SiteStatsForm.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`parseFaqForm`, `parseSiteStatsForm`, `listAdminFaqs`, `listAdminStats`, `STAT_KEYS`), Task 1 · 2의 `move_faq` · `save_site_stats`, `requireAdmin()`, `TAGS.faqs` · `TAGS.siteStats`
- Produces:
  - `type ContentFormState = { ok: true; message?: string } | { ok: false; message: string; fields?: Record<string, string> } | null`
  - `createFaq(prev, fd): Promise<ContentFormState>` — insert `select("id, is_demo")`. `42501` → 데모 한도 문구
  - `updateFaq(id: number, prev, fd): Promise<ContentFormState>` — 0행 → `저장하지 못했습니다.`
  - `deleteFaq(id: number, fd: FormData): Promise<ContentFormState>` — 0행이면 staff에게 `삭제 권한이 없습니다 (DB 권한으로 차단됨)`, 그 밖에는 `저장하지 못했습니다.`
  - `moveFaq(id: number, direction: "up" | "down", fd: FormData): Promise<ContentFormState>` — rpc `move_faq`가 false면 `순서를 바꿀 수 없습니다.`
  - `saveSiteStats(prev, fd): Promise<ContentFormState>` — rpc `save_site_stats`, 성공 `{ ok: true, message: "저장했습니다." }`
  - 모든 Action: 성공했고 `profile.role !== "demo"`면 해당 `updateTag`, 그리고 `revalidatePath`. demo면 `updateTag`를 부르지 않는다
  - 화면: 설계서 §6.2 · §6.3 표 모양. FAQ 추가 · 수정 폼은 목록 위에 펼치는 방식(수정 버튼을 누르면 그 행 아래에 폼). 삭제는 두 번 눌러야 하는 `DeleteWorkButton`과 같은 방식. 데모면 두 화면 위에 `DemoContentNotice`
- [ ] **Step 1: 실패하는 단위 테스트 작성** — `workActions.test.ts`의 `requireAdmin` · `next/cache` 모킹 방식을 따른다.
  - faqActions: `owner create calls updateTag(faqs)`, `demo create does not call updateTag`, `demo limit error shows the limit message`, `staff delete with 0 rows shows the blocked message`, `move returning false shows the move message`, `invalid form returns field errors and does not touch the db`
  - settingsActions: `owner save calls save_site_stats with 4 items and updateTag(site-stats)`, `demo save does not call updateTag`, `rpc error returns 저장하지 못했습니다.`, `invalid form does not call the rpc`
  - FaqTable: `renders unpublished rows with ○`, `first row has no enabled ↑ and last row no enabled ↓`
  - SiteStatsForm: `shows labels with line breaks in a textarea`, `shows the success message`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- faqActions settingsActions FaqTable SiteStatsForm`. 기대: FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm run lint && npm run typecheck && npm run test:unit` 전부 PASS(`serviceRoleIsolation` 포함). `npm run dev`로 데모 · owner 계정에서 두 화면을 직접 눌러 본다
- [ ] **Step 5: 커밋** — `feat: Add FAQ and site settings admin screens`

### Task 6: E2E — 공개 반영과 데모 격리

**Files:**
- Create: `tests/e2e/admin-content.spec.ts`
- Modify: `playwright.config.ts` (`works-cms` 프로젝트의 `testMatch`를 `/admin-(works|content)\.spec\.ts/`로, `chromium`의 `testIgnore`도 같이) — 시드 FAQ 개수를 기대하는 `contact.spec.ts`와 겹치지 않게 기존 스위트 뒤에 실행한다

**Interfaces:**
- Consumes: Task 5 화면, `tests/e2e/helpers.ts`의 로그인 도우미(`admin-works.spec.ts`와 같은 방식)

- [ ] **Step 1: 테스트 작성**
  - `owner stat change appears on the main page`: owner가 `projects` 값을 바꿔 저장 → `/` 숫자 영역에 새 값. 끝나면 원래 값으로 되돌려 저장
  - `owner faq appears on /contact/faq`: 추가 → 공개 페이지에 보임 → 삭제 → 사라짐
  - `demo changes stay off the public site`: demo가 숫자와 FAQ를 바꿈 → 공개 페이지에 없음, 관리자 화면에는 보임, 데모 배너 보임
  - `staff cannot delete a faq`: 차단 문구 확인(staff 계정이 E2E 시드에 없으면 이 테스트는 생략하고 통합 테스트로 갈음 — `admin-works.spec.ts`와 같은 판단)
  - `logged-in owner still sees public FAQ and stats`: owner 로그인 상태로 `/contact/faq`에 시드 FAQ 7개, `/`에 숫자 4개
- [ ] **Step 2: 실행** — `npm run build && npm run test:e2e`. 기대: 전부 PASS(새 테스트가 처음부터 통과하는 것은 앞 Task의 기능을 확인하는 E2E라서다)
- [ ] **Step 3: 커밋** — `test(e2e): Cover FAQ and site settings publishing and demo isolation`

### Task 7: 문서

**Files:**
- Modify: `README.md` — 맨 위 "현재 단계"를 4단계 완료로, 문제 · 해결 표의 `숫자 · FAQ 하드코딩` 행 결과를 "관리자 수정 (4단계)" 완료로, 아키텍처 다이어그램의 관리자 화면 노드에 `FAQ · 사이트 설정`, 권한 표에 faqs · site_stats 행, 테스트 명령 표의 통합 · E2E 설명, 로드맵 `- [x] **4단계**`. "4단계: FAQ · 사이트 설정" 절을 3단계 절 뒤에 추가(데모 사본 방식과 이유 2~3문장)

- [ ] **Step 1: 수정**
- [ ] **Step 2: 확인** — `npm run lint`(마크다운 미포함이면 생략), README의 마크다운 표 · mermaid가 깨지지 않았는지 미리보기로 확인
- [ ] **Step 3: 커밋** — `docs: Document stage 4 FAQ and site settings`

## 배포(구현 뒤, 사용자와 함께)

설계서 §9 순서대로: 마이그레이션 3개를 `npx supabase db push --remote`로 **먼저** 적용 → PR 병합 → 초기화 워크플로 실행 → 라이브 확인 → 프로필 README · Notion 갱신.
