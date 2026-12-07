# 자연건축 플랫폼 2단계 — 문의 접수 API + 관리자 문의 관리 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공개 폼 문의를 `POST /api/inquiries`로 저장하고, Supabase Auth로 로그인한 관리자(owner · staff · demo)가 `/admin`에서 문의를 조회 · 상태 변경 · 메모 · 삭제할 수 있게 한다. 데모 데이터는 매일 밤 초기화한다.

**Architecture:** DB 마이그레이션이 역할 · 문의 · 메모 · 횟수 제한 테이블과 RLS · 트리거 · RPC를 정의한다. 공개 API는 service role을 쓰는 유일한 앱 모듈(`lib/supabase/admin.ts`)을 거쳐 `submit_inquiry` RPC를 호출한다. 관리자 화면은 `@supabase/ssr` 세션 클라이언트로만 조회 · 변경하므로 RLS가 최종 방어선이다. 초기화는 GitHub Actions 예약 작업이 `scripts/reset.ts`를 실행한다.

**Tech Stack:** next 16.5 (`cacheComponents: true`, `proxy.ts`) · react 19.3 · @supabase/supabase-js 2.120 · @supabase/ssr 0.12 (신규) · server-only (신규) · zod 4.6 · vitest 5.1 · @playwright/test 1.65 · supabase CLI 3.5

**Spec:** `docs/superpowers/specs/2026-12-07-stage2-inquiries-admin-design.md` (상위: `2026-12-07-jayeon-platform-design.md`)

**이 계획의 범위:** 2단계만. 시공실적 · FAQ · 설정 관리 화면, Storage 정리, 메일 알림은 없다.

## Global Constraints

- **Next.js 16은 학습 데이터와 다르다.** 해당 기능의 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 문서를 읽는다. 특히 `app/api-reference/file-conventions/proxy.md`(미들웨어 = `proxy.ts`), Route Handler, Server Actions(`use-server.md`), `cacheComponents` 환경에서 쿠키 · 동적 데이터를 `<Suspense>` 안에서 읽는 규칙.
- `@supabase/ssr`은 `createServerClient(url, key, { cookies: { getAll, setAll } })`만 쓴다(get/set/remove 방식 금지). 세션 확인은 `auth.getClaims()`로 한다.
- 로컬에는 Docker가 없다. 로컬 통합 테스트는 `.env.local`의 **호스팅된 개발 프로젝트**에서 돌고, CI는 `supabase start`로 띄운 로컬 DB를 쓴다. 새 마이그레이션은 로컬 통합 테스트 전에 `node scripts/sb.mjs db push`로 개발 프로젝트에 적용한다.
- 테스트가 만드는 행 · 계정은 전부 `FIXTURE_PREFIX`(`__test__`)로 시작한다. 이메일은 `__test__…@jayeon-platform.example`, 문의 `name`은 `__test__…`, rate_limits `ip_hash`는 `__test__…` 형식이고, `cleanupFixtures`가 이것들을 지운다. 시드 행은 절대 지우지 않는다.
- service role 클라이언트를 만드는 앱 코드는 `lib/supabase/admin.ts` 하나뿐이고, 이를 import하는 곳은 `app/api/inquiries/route.ts` 하나뿐이다. `scripts/` · `tests/` · `lib/seed/`는 자체 클라이언트를 쓴다.
- 문구(스펙 고정):
  - 데모 안내 `SITE.demoNotice` 유지
  - 데모 삭제 차단 "데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)"
  - staff 삭제 차단 "삭제 권한이 없습니다 (DB 권한으로 차단됨)"
  - 데모 메모 한도 "데모 메모 한도에 도달했습니다. 매일 03:00에 초기화됩니다."
  - 데모 배너 "데모 계정 · 매일 03:00에 초기화됩니다"
  - 500 메시지 "잠시 후 다시 시도해 주세요."
- 상태 코드 · 라벨: `new` 접수 · `consulting` 상담 중 · `contracted` 계약 · `closed` 종료
- 분야 코드 · 라벨: `steel` 철골 · 판넬 공사 · `residence` 주거 인테리어 · `commercial` 상업공간 리모델링 · `civil` 토목 · 철거 공사 · `floor` 방수 · 바닥 공사 · `etc` 기타
- 횟수 제한 기본값: IP당 10분 3건, 전체 하루 200건. env `RATE_LIMIT_WINDOW_MAX` · `RATE_LIMIT_WINDOW_MINUTES` · `RATE_LIMIT_DAILY_MAX`로 덮어쓸 수 있다.
- 데모 메모: 본문 ≤ 300자, 초기화 사이 데모 작성 메모 총 100건
- UI 라이브러리를 추가하지 않는다. 관리자 스타일은 `styles/pages/_admin.scss` 하나에 둔다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

환경변수(신규 · 변경):

```
SUPABASE_SERVICE_ROLE_KEY        # 변경: lib/supabase/admin.ts · 시드 · 초기화 · 테스트에서만
RATE_LIMIT_SALT                  # IP 해시 솔트 (필수, 없으면 API가 500)
RATE_LIMIT_WINDOW_MAX / RATE_LIMIT_WINDOW_MINUTES / RATE_LIMIT_DAILY_MAX   # 선택
OWNER_EMAIL / OWNER_PASSWORD     # 시드 전용, 공개 금지
DEMO_EMAIL / DEMO_PASSWORD       # 공개 데모 계정 (README에 기재)
NEXT_PUBLIC_DEMO_EMAIL / NEXT_PUBLIC_DEMO_PASSWORD   # 로그인 화면 안내용
```

## Review Focus

1. 관리자 목록 검색어에 PostgREST 필터 특수문자(`,` `(` `)` `%` `*` `\`)가 들어와도 오류가 나거나 다른 행까지 걸리면 안 된다 → Task 8 `buildSearchOr` 테스트
2. `?page=abc` · `?page=-1` · 범위를 넘는 페이지, 모르는 `status` · `category` 값 → 1페이지 / 필터 무시로 처리하고 500을 내지 않는다 → Task 8 `parseListParams` 테스트
3. 상세 URL의 id가 uuid가 아니거나, 데모가 public 문의 id를 직접 열면 → 404(`notFound()`)를 낸다. 500이나 빈 화면이 아니다 → Task 9 e2e
4. 폼 제출 버튼을 두 번 누르면 → 요청은 한 번만 간다(전송 중 버튼 비활성) → Task 6 단위 테스트
5. API 본문이 JSON이 아니거나 10 KB를 넘으면 → 400 `bad_request`를 내고 DB를 호출하지 않는다 → Task 5 단위 테스트

---

### Task 1: 역할 · 문의 스키마 + RLS + 상태 이력 트리거

**Files:**
- Create: `supabase/migrations/20261209000001_inquiries_admin.sql`
- Modify: `supabase/config.jsonc` (`auth.enable_signup: false`)
- Modify: `lib/seed/fixtures.ts` (문의 · auth 사용자 · rate_limits 픽스처 정리 추가)
- Create: `tests/integration/users.ts`
- Test: `tests/integration/rls-inquiries.test.ts`

**Interfaces:**
- Produces (DB):
  - `profiles(id uuid pk → auth.users on delete cascade, name text not null, role text check in ('owner','staff','demo'), created_at)`
  - `inquiries(id uuid pk default gen_random_uuid(), source check in ('seed','public'), name, phone, category null, area null, detail, status default 'new', assignee_id → profiles on delete set null, created_at, updated_at)`. check 제약:
    - `name` 1–30자
    - `phone ~ '^[0-9-]+$'`이고 숫자만 9–11자리
    - `category`는 분야 코드 6종 또는 null
    - `area` ≤ 50자
    - `detail` 10–2000자
  - `inquiry_notes(id bigint identity pk, inquiry_id → inquiries on delete cascade, author_id → profiles null on delete set null, kind check in ('note','status'), body 1–1000자, from_status null, to_status null, created_at)`
  - `rate_limits(ip_hash text, window_start timestamptz, count int not null default 0, primary key(ip_hash, window_start))`. 정책이 없으므로 RLS on 상태에서 service role만 접근한다.
  - `public.current_app_role() returns text`: security definer, stable, `search_path=''`
  - `public.demo_note_allowed(p_body text) returns boolean`: security definer. 역할이 demo가 아니면 true. demo면 `char_length(p_body) <= 300`이고, demo 프로필이 쓴 `kind='note'` 수가 100 미만일 때만 true.
  - 트리거:
    - `inquiries_set_updated_at`
    - `inquiries_log_status`: after update of status, `old.status is distinct from new.status`일 때만 동작한다. security definer 함수가 `kind='status', author_id=auth.uid(), from/to, body = from || ' → ' || to`를 insert한다.
  - 권한:
    - `grant select, delete on inquiries to authenticated`
    - `grant update (status, assignee_id) on inquiries to authenticated`
    - `grant select, insert, delete on inquiry_notes to authenticated`
    - `grant select, update on profiles to authenticated`
    - anon에는 이 테이블들에 대한 권한이 없다.
  - 정책 (스펙 §5.4 표 그대로):
    - "볼 수 있는 문의" = `current_app_role() in ('owner','staff') or (current_app_role() = 'demo' and source = 'seed')`
    - notes insert = `kind='note' and author_id = auth.uid() and exists(볼 수 있는 문의) and demo_note_allowed(body)`
    - notes delete는 owner만
    - profiles select는 역할이 있는 사용자 전원, profiles update는 owner만
- Produces (TS, `tests/integration/users.ts`):
  - `createTestUser(role: 'owner'|'staff'|'demo'|null, tag: string): Promise<{ id: string; email: string; client: SupabaseClient }>`: service role로 `__test__` 이메일 사용자를 만든다. role이 null이 아니면 profile을 insert하고, 로그인한 anon-key 클라이언트를 돌려준다.
- Produces (`lib/seed/fixtures.ts`): `cleanupFixtures`가 다음을 추가로 지운다.
  - `name like '__test__%'` 문의
  - `ip_hash like '__test__%'` rate_limits
  - 이메일이 `__test__`로 시작하는 auth 사용자(`auth.admin.listUsers` → `deleteUser`)

- [ ] **Step 1: 실패하는 통합 테스트 작성** — `rls-inquiries.test.ts`. beforeAll에서 owner · staff · demo · 프로필 없는 사용자를 만들고, service role로 seed 문의 1건과 public 문의 1건(`name: TAG-…`)을 insert한다.
  - `anon cannot select inquiries` → `data` 빈 배열 또는 error
  - `anon cannot insert inquiries` → error
  - `demo sees only seed inquiries` → public id 조회 결과 `[]`, seed id 조회 결과 길이 1
  - `demo can change status and assignee of seed inquiry` → error null
  - `demo cannot update detail` → error (column privilege)
  - `demo delete affects 0 rows` → `.delete().eq('id', seedId).select('id')`의 `data`가 `[]`이고 행이 그대로 남아 있음
  - `staff sees public inquiries but delete affects 0 rows`
  - `owner can delete` → `data` 길이 1
  - `user without profile is denied everything` → inquiries · profiles select 결과 `[]`
  - `direct status update writes a status note` → demo가 `status: 'consulting'`으로 update하면 notes에 `kind='status', from_status='new', to_status='consulting', author_id=demo.id` 행이 1건 생김
  - `same-status update writes no note`
  - `kind=status insert is rejected` · `insert with another author_id is rejected`
  - `demo note over 300 chars is rejected` · `staff note of 1000 chars is accepted`
  - `demo note quota`: 현재 demo 역할이 쓴 `kind='note'` 수 n을 센 뒤, service role로 `99 - n`건을 테스트용 seed 문의(`__test__` 이름)에 insert → demo insert 1건 성공 → 다음 1건 거부. 테스트 문의를 지우면 cascade로 정리된다
  - `profiles: demo reads all names, cannot update role; owner can update role`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project integration tests/integration/rls-inquiries.test.ts` → Expected: FAIL (`relation "public.inquiries" does not exist`)
- [ ] **Step 3: 마이그레이션 작성 → 개발 프로젝트에 적용** — 위 Interfaces 그대로 작성한다. 모든 함수에 `set search_path = ''`를 넣는다. `revoke execute ... from public`을 먼저 하고 필요한 역할에만 grant한다. Run: `node scripts/sb.mjs db push` → 적용 성공
- [ ] **Step 4: `config.jsonc`의 `enable_signup`을 `false`로, `users.ts` · `fixtures.ts` 구현**
- [ ] **Step 5: 통과 확인** — 같은 명령 → PASS. `npm run test:int` 전체 → PASS (1단계 테스트 회귀 없음)
- [ ] **Step 6: Commit** — `feat(db): Add roles, inquiries and notes with RLS and status history trigger`

### Task 2: `submit_inquiry` RPC + 횟수 제한

**Files:**
- Create: `supabase/migrations/20261209000002_submit_inquiry.sql`
- Test: `tests/integration/submit-inquiry.test.ts`

**Interfaces:**
- Consumes: Task 1의 `inquiries` · `rate_limits`
- Produces: `public.submit_inquiry(p_ip_hash text, p_name text, p_phone text, p_category text, p_area text, p_detail text, p_window_max int default 3, p_window_minutes int default 10, p_daily_max int default 200) returns uuid`
  - security invoker이고 `grant execute`는 service_role에만 준다.
  - 같은 트랜잭션 안에서 `(p_ip_hash, 구간 시작)` 행과 `('__global__', date_trunc('day', now()))` 행을 `insert … on conflict do update set count = count + 1 returning count`로 올린다. 어느 쪽이든 한도를 넘으면 `raise exception 'rate_limited' using errcode = 'P0001'`를 낸다. 예외가 나면 트랜잭션이 롤백되므로 카운트도 올라가지 않는다.
  - 구간 시작 = `to_timestamp(floor(extract(epoch from now()) / (p_window_minutes*60)) * (p_window_minutes*60))`
  - `source`는 `'public'`으로 고정하고 새 id를 돌려준다.

- [ ] **Step 1: 실패하는 테스트 작성** — IP는 `__test__ip-${Date.now()}`, `p_daily_max: 100000`.
  - `anon and authenticated cannot execute` → error
  - `service role inserts a public inquiry and returns its id` → 조회 결과 `source === 'public'`, `status === 'new'`
  - `4th call in the window with p_window_max 3 fails with rate_limited` → `error.message`에 `rate_limited`가 포함됨, inquiries 증가 3건
  - `another ip is unaffected`
  - `invalid detail (5 chars) fails with check violation and does not count` → 이후 같은 IP로 3건 성공
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project integration tests/integration/submit-inquiry.test.ts` → FAIL (function does not exist)
- [ ] **Step 3: 마이그레이션 작성 + `node scripts/sb.mjs db push`**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 5: Commit** — `feat(db): Add submit_inquiry RPC with per-IP and daily rate limits`

### Task 3: 시드 계정 · 시드 문의 · `reset_demo_data` · 초기화 스크립트 · 예약 작업

**Files:**
- Create: `supabase/migrations/20261209000003_reset_demo_data.sql`
- Create: `supabase/seed/inquiries.json` (12건)
- Create: `lib/seed/accounts.ts`
- Create: `scripts/reset.ts`
- Modify: `scripts/seed.ts` (계정 · 문의 시드 추가)
- Modify: `package.json` (`"reset": "tsx scripts/reset.ts"`)
- Modify: `.github/workflows/ci.yml` (integration · e2e job `env`에 CI용 계정 · 솔트 값 추가)
- Create: `.github/workflows/reset.yml`
- Test: `tests/integration/reset.test.ts`, `tests/integration/seed.test.ts`(확장)

**Interfaces:**
- Produces (DB): `public.reset_demo_data(p_inquiries jsonb, p_owner uuid) returns void`
  - security invoker, service_role만 실행할 수 있다.
  - 한 트랜잭션 안에서 다음을 한다:
    1. `delete from inquiries where source='seed'`
    2. `p_inquiries`의 각 원소를 insert한다. 원소 형식은 `{name, phone, category, area, detail, status, days_ago, assignee: 'owner'|null, notes: [{kind, body, from_status?, to_status?, days_ago}]}`이고, `created_at = now() - days_ago * interval '1 day'`, 메모 `author_id = p_owner`로 넣는다. 직접 insert이므로 상태 트리거는 동작하지 않는다.
    3. `delete from inquiries where source='public' and created_at < now() - interval '7 days'`
    4. `delete from rate_limits where window_start < now() - interval '1 day'`
- Produces (TS):
  - `lib/seed/accounts.ts`
    - `ensureAccount(client: SupabaseClient, a: { email: string; password: string; name: string; role: 'owner'|'demo' }): Promise<string>`: 같은 role이고 이메일이 `__test__`로 시작하지 않는 사용자 중 가장 먼저 만든 계정이 있으면 그 사용자의 이메일 · 비밀번호를 env 값으로 덮어쓰고 id를 돌려준다. 없으면 `auth.admin.createUser({ email_confirm: true })` 후 profile을 insert한다. 같은 이메일의 사용자가 이미 있으면 그 사용자를 쓴다.
    - `accountsFromEnv(): { owner: …; demo: … }`: 4개 env가 없으면 throw
  - `scripts/seed.ts`의 `seedDatabase`가 계정 2개를 보장한 뒤 `reset_demo_data(inquiries.json, ownerId)`를 호출한다. 반환값에 `inquiries` 수가 추가된다.
  - `scripts/reset.ts`
    - `resetDemo(client): Promise<{ inquiries: number }>`: 계정 보장 후 `reset_demo_data`를 호출한다.
    - `restoreDemoCredentials(client): Promise<void>`: `ensureAccount(demo)`만 한다.
    - CLI: `--credentials-only` 플래그가 있으면 `restoreDemoCredentials`만 실행한다.
- 시드 문의 내용: 12건. 상태 4종이 각 3건이고 분야 6종을 고루 섞는다. `days_ago`는 0–20 사이로 하되 최근 7일 안에 7건 이상이 들어가게 한다. 연락처는 `010-0000-0001`…`010-0000-0012`, 이름은 가짜 한국 이름이다. `consulting` · `contracted` · `closed` 건에는 상태 이력 메모와 일반 메모를 1–3개씩 넣는다.
- `reset.yml`:
  - `on.schedule`: `"0 18 * * *"`, `"*/30 * * * *"` / `workflow_dispatch`
  - `npm ci` 후 실행 명령: `github.event.schedule == '*/30 * * * *'`이면 `npm run reset -- --credentials-only`, 아니면 `npm run reset`
  - env는 secrets `SUPABASE_URL`(→ `NEXT_PUBLIC_SUPABASE_URL`) · `SUPABASE_SERVICE_ROLE_KEY` · `OWNER_EMAIL` · `OWNER_PASSWORD` · `DEMO_EMAIL` · `DEMO_PASSWORD`에서 받는다.
- CI job env(공개해도 되는 테스트 값):
  - `OWNER_EMAIL: owner@jayeon-platform.example`, `OWNER_PASSWORD: ci-owner-password`
  - `DEMO_EMAIL: demo@jayeon-platform.example`, `DEMO_PASSWORD: demo-jayeon-2026`
  - `NEXT_PUBLIC_DEMO_EMAIL` · `NEXT_PUBLIC_DEMO_PASSWORD`는 위 demo 값과 같게
  - `RATE_LIMIT_SALT: ci-salt`

- [ ] **Step 1: 실패하는 테스트 작성** — `reset.test.ts`. env의 시드 계정을 그대로 쓴다(개발 프로젝트 · CI DB 전용).
  - `reset restores seed inquiries`: 시드 문의 1건 status를 바꾼 뒤 `resetDemo` → seed 문의 수 = 12, 모두 원래 상태
  - `deletes public inquiries older than 7 days, keeps recent ones`: service role로 `created_at = now()-8d`와 `now()-1d`인 `__test__` public 문의 insert → reset 후 8일 건만 사라짐
  - `restoreDemoCredentials restores a changed password`: demo 비밀번호를 admin API로 바꾼 뒤 → 복구 → env 비밀번호로 `signInWithPassword` 성공
  - `anon cannot execute reset_demo_data`
  - `seed.test.ts`에 `seed creates owner and demo profiles` 추가
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project integration tests/integration/reset.test.ts` → FAIL
- [ ] **Step 3: 마이그레이션 + `db push`, `accounts.ts` · `inquiries.json` · `reset.ts` · seed 확장 · `reset.yml` · CI env 구현.** `.env.local`에도 계정 · 솔트 값을 추가한다(커밋 금지).
- [ ] **Step 4: 통과 확인** — `npm run seed` 성공 출력에 `inquiries: 12` → `npm run test:int` → PASS
- [ ] **Step 5: Commit** — `feat(seed): Seed admin accounts and demo inquiries; nightly reset workflow`

### Task 4: 문의 입력 스키마 · 분야 · 상태 상수 · IP 해시

**Files:**
- Create: `lib/inquiries/constants.ts`, `lib/inquiries/schema.ts`, `lib/inquiries/ip.ts`
- Test: `tests/unit/inquirySchema.test.ts`, `tests/unit/ip.test.ts`

**Interfaces:**
- Produces:
  - `INQUIRY_CATEGORIES: readonly { code: CategoryCode; label: string }[]` · `type CategoryCode = 'steel'|'residence'|'commercial'|'civil'|'floor'|'etc'`
  - `INQUIRY_STATUSES: readonly { code: InquiryStatus; label: string }[]` · `type InquiryStatus = 'new'|'consulting'|'contracted'|'closed'`
  - `categoryLabel(code: string | null): string` · `statusLabel(code: string): string`
  - `inquiryInputSchema` (zod)
    - `name`: trim, 1–30
    - `phone`: 숫자만 추출해 9–11자리면 `formatPhone(digits)`로 변환한다. 공백 · 하이픈 섞인 입력도 허용한다.
    - `category`: 코드 enum 또는 `''`/undefined → `null`
    - `area`: trim, ≤ 50, `''` → `null`
    - `detail`: trim, 10–2000
    - `agree`: `z.literal(true)`
    - 모든 메시지는 한국어
  - `type InquiryInput = z.output<typeof inquiryInputSchema>`
  - `fieldErrors(error: z.ZodError): Record<string, string>`: 필드별 첫 메시지
  - `clientIp(headers: Headers): string`: `x-forwarded-for`의 첫 값을 trim해서 돌려준다. 없으면 `x-real-ip`, 그것도 없으면 `'unknown'`
  - `hashIp(ip: string, salt: string): string`: `sha256(salt + ':' + ip)`의 hex 값 (`node:crypto`)

- [ ] **Step 1: 실패하는 테스트 작성**
  - `accepts a valid input and normalizes phone` → `'010 1234 5678'` → `'010-1234-5678'`
  - `rejects 8 and 12 digit phones`
  - `name 31 chars rejected, 30 accepted`
  - `detail 9 chars rejected, 2000 accepted, 2001 rejected`
  - `area 51 rejected`
  - `unknown category rejected; '' becomes null`
  - `agree false rejected`
  - `fieldErrors returns { phone: '…' } shape`
  - `clientIp takes the first x-forwarded-for value`
  - `clientIp falls back to unknown`
  - `hashIp is stable and salt-dependent, never contains the ip`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project unit tests/unit/inquirySchema.test.ts tests/unit/ip.test.ts` → FAIL (module not found)
- [ ] **Step 3: 구현** — zod 4 API는 `node_modules/zod`의 타입으로 확인한다(`z.literal`, `.transform`, `z.flattenError`).
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 5: Commit** — `feat(inquiries): Add input schema, category/status constants and IP hashing`

### Task 5: 공개 문의 API + service role 격리

**Files:**
- Create: `lib/supabase/admin.ts`
- Create: `lib/inquiries/http.ts`
- Create: `app/api/inquiries/route.ts`
- Create: `tests/stubs/server-only.ts` (빈 모듈)
- Modify: `vitest.config.ts` (`resolve.alias`에 `"server-only"` → stub 추가)
- Modify: `package.json` (`server-only` 의존성), `.env.example` (service role 설명 변경 · 신규 변수)
- Test: `tests/unit/inquiriesRoute.test.ts`, `tests/unit/serviceRoleIsolation.test.ts`, `tests/integration/inquiries-api.test.ts`

**Interfaces:**
- Consumes: Task 2 `submit_inquiry`, Task 4 `inquiryInputSchema` · `fieldErrors` · `clientIp` · `hashIp`
- Produces:
  - `lib/supabase/admin.ts` (`import "server-only"`): `submitInquiry(input: InquiryInput, ipHash: string): Promise<{ ok: true; id: string } | { ok: false; reason: 'rate_limited' | 'error' }>`. 다른 export는 없다. 한도는 env에서 읽어 RPC 인자로 넘긴다.
  - `lib/inquiries/http.ts`: `apiError(status: 400|422|429|500, code: 'bad_request'|'validation_failed'|'rate_limited'|'internal', message: string, extra?: { fields?: Record<string,string>; retryAfter?: number }): Response`. 형식은 `{ error: { code, message, fields? } }`이고, 429에는 `Retry-After` 헤더를 붙인다(`RATE_LIMIT_WINDOW_MINUTES*60`).
  - `POST /api/inquiries` 처리 순서:
    1. `content-length > 10240`이거나 실제 본문 > 10 KB → 400
    2. JSON 파싱 실패 → 400
    3. `botcheck` truthy → 201 `{ ok: true }` (DB 호출 없음)
    4. 검증 실패 → 422 + `fields`
    5. `RATE_LIMIT_SALT` 없음 → 500
    6. `submitInquiry` 결과: rate_limited → 429, error → 500 (`console.error`로 내부 로그), ok → 201 `{ ok: true }`

- [ ] **Step 1: 실패하는 단위 테스트 작성** — `inquiriesRoute.test.ts`. `vi.mock('@/lib/supabase/admin')`으로 `submitInquiry`를 mock하고 `RATE_LIMIT_SALT`를 stub한다. `POST(new Request(...))`를 직접 호출한다.
  - `non-JSON body → 400 bad_request, submitInquiry not called`
  - `body over 10 KB → 400, not called`
  - `honeypot checked → 201, not called`
  - `invalid phone → 422 with fields.phone`
  - `rate_limited → 429 with Retry-After '600'`
  - `submit error → 500 with message '잠시 후 다시 시도해 주세요.'`
  - `valid → 201, submitInquiry called with normalized phone and a 64-char hex ipHash`
  - `missing salt → 500, not called`
- [ ] **Step 2: 실패하는 격리 테스트 작성** — `serviceRoleIsolation.test.ts`: `app/` · `lib/` · `components/` · `proxy.ts`의 `.ts/.tsx`를 재귀로 읽는다.
  - `only the inquiries route imports lib/supabase/admin` → `['app/api/inquiries/route.ts']`
  - `SUPABASE_SERVICE_ROLE_KEY appears only in lib/supabase/admin.ts`
- [ ] **Step 3: 실패 확인** — Run: `npx vitest run --project unit tests/unit/inquiriesRoute.test.ts tests/unit/serviceRoleIsolation.test.ts` → FAIL
- [ ] **Step 4: 구현** (`npm i server-only`, stub · alias, admin.ts, http.ts, route.ts, `.env.example`)
- [ ] **Step 5: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 6: 통합 테스트** — `inquiries-api.test.ts`: 실제 `POST`에 `x-forwarded-for: __test__api-${Date.now()}`를 넣고, `RATE_LIMIT_WINDOW_MAX=2`, `RATE_LIMIT_DAILY_MAX=100000` env stub으로 호출한다.
  - 1·2번째 → 201이고 DB에 `__test__` 이름의 public 문의가 2건 생김
  - 3번째 → 429
  - Run: `npx vitest run --project integration tests/integration/inquiries-api.test.ts` → PASS
- [ ] **Step 7: Commit** — `feat(api): Add POST /api/inquiries with validation, rate limit and honeypot`

### Task 6: 문의 폼 연결

**Files:**
- Modify: `components/contact/ContactForm.tsx` (`disabled` prop 제거, `WORK_TYPES` → `INQUIRY_CATEGORIES`, fetch 제출)
- Modify: `app/contact/page.tsx`
- Modify: `styles/pages/` 중 contact 스타일 파일 (필드 에러 · 상단 메시지 · 완료 메시지 클래스)
- Test: `tests/unit/ContactForm.test.tsx`, `tests/e2e/contact.spec.ts`(수정)

**Interfaces:**
- Consumes: Task 4 `INQUIRY_CATEGORIES`, Task 5 응답 형식
- Produces: `ContactForm()` (props 없음)
  - 상태: `idle | submitting | success | error`
  - 제출하면 FormData를 `{ name, phone, category, area, detail, agree: boolean, botcheck: boolean }` JSON으로 바꿔 `fetch('/api/inquiries', { method: 'POST' })`로 보낸다.
  - `submitting` 동안 버튼 `disabled`와 `aria-busy`를 켠다.
  - 201 → 폼을 리셋하고 `role="status"`로 "문의가 접수되었습니다. 확인 후 연락드리겠습니다."를 보여준다.
  - 422 → 각 필드 아래 `id="<field>-error"` 메시지를 띄우고 입력에 `aria-invalid` · `aria-describedby`를 단다.
  - 429 · 500 · 네트워크 오류 → 폼 상단에 `role="alert"`로 응답 message를 보여준다. 네트워크 오류면 "네트워크 오류입니다. 잠시 후 다시 시도해 주세요."
  - 컴포넌트 주석은 Route Handler 기준으로 바꾼다.

- [ ] **Step 1: 실패하는 단위 테스트 작성** (`vi.stubGlobal('fetch', …)`)
  - `posts JSON to /api/inquiries with category code`
  - `double click sends one request` (fetch가 resolve되기 전에 두 번 클릭 → 호출 1회)
  - `success resets form and shows status message`
  - `422 shows field error under phone with aria-invalid`
  - `429 shows server message in alert`
  - `network failure shows fallback alert`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project unit tests/unit/ContactForm.test.tsx` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: e2e 수정** — `contact form shows the demo notice and is disabled`를 다음 테스트로 바꾼다: `submitting the form shows the success message`. 데모 안내를 확인하고, 값을 입력하고 동의를 체크한 뒤 제출하면 완료 메시지가 보여야 한다. 이름은 `__test__e2e-${Date.now()}`로 한다. 이 행은 global cleanup이 지운다.
- [ ] **Step 5: 통과 확인** — `npm run test:unit` → PASS, `npm run build && npx playwright test tests/e2e/contact.spec.ts` → PASS
- [ ] **Step 6: Commit** — `feat(contact): Submit inquiries to the API with inline errors`

### Task 7: 인증 기반 — 세션 클라이언트 · proxy · 레이아웃 분리 · 로그인/로그아웃

**Files:**
- Move: `app/{page,business,company,contact,guide,portfolio}` → `app/(site)/…` (`git mv`, URL 변화 없음)
- Create: `app/(site)/layout.tsx` (기존 루트 레이아웃의 `MotionProvider` · `Header` · `Footer`)
- Modify: `app/layout.tsx` (html · head · body만)
- Create: `lib/supabase/server.ts`, `lib/auth/admin.ts`, `proxy.ts`
- Create: `app/admin/layout.tsx`, `app/admin/login/page.tsx`, `app/admin/login/actions.ts`, `app/admin/(panel)/layout.tsx`, `app/admin/(panel)/actions.ts`
- Create: `styles/pages/_admin.scss` (+ `styles/style.scss`에 `@use`)
- Modify: `package.json` (`@supabase/ssr`)
- Test: `tests/e2e/admin-auth.spec.ts`, 기존 `tests/e2e/layout.spec.ts` · `pages.spec.ts` 회귀

**Interfaces:**
- Produces:
  - `lib/supabase/server.ts`: `createSessionClient(): Promise<SupabaseClient>`. `next/headers`의 `cookies()`로 getAll · setAll을 구현하고, 서버 컴포넌트에서 setAll이 실패하면 무시한다(갱신은 proxy가 담당).
  - `lib/auth/admin.ts`
    - `type AdminRole = 'owner'|'staff'|'demo'`
    - `requireAdmin(): Promise<{ supabase: SupabaseClient; profile: { id: string; name: string; role: AdminRole } }>`
    - 세션이 없으면 `redirect('/admin/login')`. 프로필이 없으면 `signOut({ scope: 'local' })` 후 `redirect('/admin/login?error=no_profile')`
  - `proxy.ts`: matcher `['/admin/:path*']`. 요청 · 응답 쿠키로 server client를 만들고 `getClaims()`를 호출한다. claims가 없고 경로가 `/admin/login`이 아니면 `/admin/login`으로 redirect한다. 로그인 상태로 `/admin/login`에 오면 `/admin`으로 보낸다.
  - `app/admin/login/actions.ts`: `signIn(prev: { error?: string }, formData: FormData): Promise<{ error?: string }>`. 성공하면 `redirect('/admin')`, 실패하면 `{ error: '이메일 또는 비밀번호가 올바르지 않습니다.' }`
  - `app/admin/(panel)/actions.ts`: `signOut(): Promise<void>` (`scope: 'local'` → `/admin/login`)
  - 로그인 페이지
    - 이메일 · 비밀번호 입력의 `defaultValue`를 `NEXT_PUBLIC_DEMO_EMAIL` · `NEXT_PUBLIC_DEMO_PASSWORD`로 채우고, "면접관용 데모 계정이 입력되어 있습니다" 안내를 둔다.
    - `?error=no_profile`이면 "관리자 권한이 없는 계정입니다."를 보여준다.
  - `(panel)/layout.tsx`
    - `requireAdmin()`을 호출한다.
    - 헤더에 "자연건축 관리자", 대시보드 · 문의 링크, 사용자 이름(역할), 로그아웃 버튼을 둔다.
    - role이 demo면 데모 배너를 보여준다.
    - `cacheComponents` 규칙에 맞게 세션 읽기를 `<Suspense>` 경계 안에 둔다.

- [ ] **Step 1: 실패하는 e2e 작성** — `admin-auth.spec.ts`
  - `anonymous /admin redirects to /admin/login`
  - `anonymous /admin/inquiries redirects to /admin/login`
  - `demo logs in with prefilled credentials and sees the demo banner`
  - `wrong password shows error`
  - `logout returns to login and /admin redirects again`
- [ ] **Step 2: 실패 확인** — Run: `npm run build && npx playwright test tests/e2e/admin-auth.spec.ts` → FAIL
- [ ] **Step 3: 구현** — 먼저 Next 16 문서(proxy · cookies · use-server · Suspense/cacheComponents)를 읽는다. `npm i @supabase/ssr`
- [ ] **Step 4: 통과 확인** — `npm run typecheck && npm run build && npm run test:e2e` → 전부 PASS (공개 페이지 회귀 포함)
- [ ] **Step 5: Commit** — `feat(admin): Add Supabase session auth, proxy guard and login/logout`

### Task 8: 대시보드 + 문의 목록

**Files:**
- Create: `lib/admin/inquiries.ts`
- Create: `app/admin/(panel)/page.tsx`, `app/admin/(panel)/inquiries/page.tsx`
- Modify: `styles/pages/_admin.scss`
- Test: `tests/unit/adminInquiries.test.ts`, `tests/e2e/admin-inquiries.spec.ts`

**Interfaces:**
- Consumes: Task 7 `requireAdmin`, Task 4 상수
- Produces (`lib/admin/inquiries.ts`):
  - `PAGE_SIZE = 20`
  - `parseListParams(sp: Record<string, string | string[] | undefined>): { status: InquiryStatus | null; category: CategoryCode | null; q: string; page: number }`. 잘못된 값은 null / 1로 바꾸고, `q`는 trim해서 최대 50자로 자른다.
  - `buildSearchOr(q: string): string | null`: `,()%*\` 와 `.`을 공백으로 바꾸고 trim한다. 비면 null, 아니면 `name.ilike.%${q}%,detail.ilike.%${q}%`
  - `listInquiries(supabase, params): Promise<{ rows: InquiryRow[]; total: number; page: number; pageCount: number }>`. `count: 'exact'`, `created_at desc`, `assignee:profiles(name)`를 조인한다. `page > pageCount`면 마지막 페이지로 다시 조회한다.
  - `getDashboard(supabase): Promise<{ counts: Record<InquiryStatus, number>; daily: { date: string; count: number }[]; recent: InquiryRow[] }>`. `daily`는 오늘 포함 KST 기준 7일 오름차순이고, 접수 0건인 날도 넣는다.
  - `type InquiryRow = { id; name; phone; category; area; status; created_at; assignee: { name: string } | null }`
- 화면 (스펙 §5.5 스케치):
  - 대시보드: 상태 카드 4개(각각 `/admin/inquiries?status=…` 링크), 7일 CSS 막대, 최근 5건 표
  - 목록: `<form method="get">`(상태 · 분야 select, 검색 input), 표, 이전/다음 링크(쿼리 유지), 결과가 없으면 "조건에 맞는 문의가 없습니다."

- [ ] **Step 1: 실패하는 단위 테스트 작성**
  - `parseListParams: page 'abc' → 1, '-1' → 1, '3' → 3`
  - `unknown status/category → null`
  - `q over 50 chars truncated`
  - `buildSearchOr('a,b(c)%') → 'name.ilike.%a b c%,detail.ilike.%a b c%'`처럼 특수문자가 공백으로 치환됨 (정확한 공백 처리는 구현이 정하되 특수문자는 남지 않음)
  - `buildSearchOr('  ') → null`
  - `daily buckets: given rows at KST 2026-12-07 00:30 and 2026-12-06 23:30 → counted on different days` (getDashboard의 버킷 함수 `bucketDaily(rows, now)`를 export해서 테스트)
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project unit tests/unit/adminInquiries.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 5: e2e 작성 · 실행** — `admin-inquiries.spec.ts` (demo로 로그인)
  - `dashboard shows four status cards summing to 12`
  - `status card links to filtered list`
  - `search with special characters ',(%' renders an empty-state, not an error`
  - `?page=999 renders the last page`
  - `public inquiries are not listed for demo` (Task 6 e2e가 만든 `__test__e2e` 이름이 보이지 않음)
  - Run: `npm run build && npx playwright test tests/e2e/admin-inquiries.spec.ts` → PASS
- [ ] **Step 6: Commit** — `feat(admin): Add inquiries dashboard and filterable list`

### Task 9: 문의 상세 + 변경 Server Actions

**Files:**
- Create: `app/admin/(panel)/inquiries/[id]/page.tsx`, `app/admin/(panel)/inquiries/[id]/actions.ts`, `components/admin/InquiryControls.tsx`(client: 상태 · 담당자 select, 메모 폼, 삭제 버튼 + 결과 메시지)
- Modify: `lib/admin/inquiries.ts` (`getInquiry`)
- Test: `tests/unit/inquiryActions.test.ts`, `tests/e2e/admin-detail.spec.ts`

**Interfaces:**
- Consumes: Task 1 정책 · 트리거, Task 7 `requireAdmin`
- Produces:
  - `getInquiry(supabase, id: string): Promise<{ inquiry: InquiryRow & { detail: string; assignee_id: string | null }; notes: { id; kind; body; from_status; to_status; created_at; author: { name: string } | null }[]; admins: { id: string; name: string; role: AdminRole }[] } | null>`. id가 uuid 형식이 아니거나 행이 없으면 null을 돌려주고, 페이지는 `notFound()`를 부른다.
  - `actions.ts`의 action은 모두 `(id: string, formData: FormData) => Promise<ActionResult>`이고 `type ActionResult = { ok: true } | { ok: false; message: string }`이다. 시작할 때 `requireAdmin()`을 부르고, 끝나면 `revalidatePath('/admin', 'layout')`을 부른다.
    - `changeStatus`: `status`가 코드 4종이 아니면 거부. `update({ status })`만 한다(이력은 트리거가 기록).
    - `assign`: `assignee_id`는 uuid 또는 `''` → null
    - `addNote`: body를 trim한다. 1–1000자이고 demo는 300자까지라서 초과하면 "데모 계정 메모는 300자까지입니다." insert가 RLS 거부(`42501`)되고 role이 demo면 → 데모 메모 한도 문구
    - `deleteInquiry`: `.delete().eq('id', id).select('id')`. 결과가 0건이면 role에 따라 데모 · staff 차단 문구, owner면 "이미 삭제되었거나 없는 문의입니다." 성공하면 `redirect('/admin/inquiries')`
  - 상세 화면: 문의 전문, 상태 select, 담당자 select(admins), 삭제 버튼(모든 역할에 표시), 메모 타임라인(최신순, `kind='status'`는 "상태 변경: 접수 → 상담 중"으로 표시), 메모 입력

- [ ] **Step 1: 실패하는 단위 테스트 작성** — `requireAdmin`과 supabase 체인을 mock한다.
  - `changeStatus rejects unknown status without calling update`
  - `addNote demo 301 chars → message '데모 계정 메모는 300자까지입니다.'`
  - `addNote 42501 for demo → quota message`
  - `deleteInquiry 0 rows as demo → '데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)'`
  - `deleteInquiry 0 rows as staff → staff message`
  - `getInquiry('not-a-uuid') → null without querying`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run --project unit tests/unit/inquiryActions.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 → PASS
- [ ] **Step 5: e2e 작성 · 실행** — `admin-detail.spec.ts` (demo). e2e가 시드 데이터를 바꾸므로 `test.describe.configure({ mode: 'serial' })`로 직렬 실행한다.
  - `change status shows a status entry in the timeline`
  - `add note appears at top of timeline`
  - `delete as demo shows DB-blocked message and the inquiry remains`
  - `/admin/inquiries/not-a-uuid → 404`
  - `demo opening a public inquiry id → 404`: id는 service role로 조회한다. 테스트 파일 안에서 `createClient`를 쓰고, env가 없으면 skip
  - Run: `npm run build && npx playwright test tests/e2e/admin-detail.spec.ts` → PASS
- [ ] **Step 6: Commit** — `feat(admin): Add inquiry detail with status, assignee, notes and delete`

### Task 10: 문서 · 최종 검증 · 배포 준비

**Files:**
- Modify: `README.md`
  - 문제 표의 2단계 항목
  - 로드맵 체크
  - 권한 표(스펙 §5.4)
  - 데모 계정(`DEMO_EMAIL` · `DEMO_PASSWORD` 값)
  - 공개 API 명세: 요청 예시와 201/400/422/429/500 응답 예시
  - "service role을 어디서 왜 쓰는가": DB 권한이 아니라 코드 격리 + 테스트로 보장한다는 점을 정직하게 쓴다
  - 데모 한계: 메모 한도, 계정 복구 30분, 매일 03:00 초기화
  - 예약 작업이 60일 동안 저장소 활동이 없으면 GitHub이 자동으로 꺼진다는 점
  - 트러블슈팅은 작업 중 실제로 겪은 것만 쓴다
- Modify: `.env.example` (최종 확인)

- [ ] **Step 1: 전체 검증** — Run: `npm run lint && npm run typecheck && npm run test:unit && npm run test:int && npm run build && npm run test:e2e` → 전부 PASS
- [ ] **Step 2: README 작성**
- [ ] **Step 3: Commit** — `docs: Document stage 2 API, permissions and demo account`
- [ ] **Step 4: 사용자 확인이 필요한 외부 작업 목록을 정리해 보고한다 (직접 실행하지 않음)**
  - 운영 Supabase 프로젝트: `db push`, Auth 이메일 가입 끄기, `npm run seed`
  - Vercel env: `SUPABASE_SERVICE_ROLE_KEY` · `RATE_LIMIT_SALT` · `NEXT_PUBLIC_DEMO_*`
  - GitHub Secrets: `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` · `OWNER_*` · `DEMO_*`
  - `stage-2` 브랜치 push 및 PR
