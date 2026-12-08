# 방문 예약 관리 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** jayeon 관리자 화면에서 방문 예약 목록 · 취소 · 예약 가능 시간 관리를 하고, visit-booking-api가 jayeon의 Supabase 로그인 토큰을 JWKS로 직접 확인해 역할별 권한을 적용한다.

**Architecture:** jayeon 서버(서버 컴포넌트 · Server Action)가 직원의 Supabase access token을 `Authorization: Bearer`로 API에 전달한다. API는 ES256 토큰을 Supabase JWKS로 검증하고, Custom Access Token Hook이 넣은 `app_role` 클레임으로 권한을 나눈다. 데모 계정은 `source='seed'` 예약과 `source='demo'` 시간만 다룬다.

**Tech Stack:** API — Express 5, TypeScript, PostgreSQL/PGlite, jose 6, zod 4, vitest + supertest. jayeon — Next.js 16 (App Router), Supabase (`@supabase/ssr`), vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-visit-admin-design.md` (jayeon-platform)

**저장소 경로:** `API` = `C:/Users/C/OneDrive/Desktop/Frontend/github/visit-booking-api`, `JAYEON` = `C:/Users/C/OneDrive/Desktop/Frontend/github/jayeon-platform`

## Global Constraints

- 역할은 `owner` · `staff` · `demo` 세 가지. 토큰 클레임 이름은 `app_role`.
- Supabase 토큰 검증: `algorithms: ["ES256"]`, `issuer: <SUPABASE_URL>/auth/v1`, `audience: "authenticated"`.
- API 자체 HS256 토큰은 계속 받는다. actor는 `{ id: "admin:<sub>", role: "owner" }`.
- `SUPABASE_URL`이 없으면 API는 Supabase 토큰을 받지 않는다 (HS256만).
- 데모 권한: 예약은 `source='seed'`만, 시간 추가는 `source='demo'`로, 데모가 만든 미래 시간 합계 20개까지 (넘으면 429 `DEMO_QUOTA`), 시간 삭제는 `source='demo'`만.
- 데모가 다른 예약을 취소하려 하면 404 `BOOKING_NOT_FOUND` (존재 여부를 숨김). 데모가 남의 시간을 지우려 하면 404 `SLOT_NOT_FOUND`.
- 예약 기록(취소 포함)이 있는 시간은 지우지 않는다 → 409 `SLOT_HAS_BOOKING`.
- 매일 초기화: 시드 예약 5건(1건은 `cancelled`), 데모 시간 0건.
- 관리자 화면 시간 표시는 KST(`Asia/Seoul`). API 호출 시간 제한 75초. 응답을 기다리는 동안 "예약 서버를 깨우는 중입니다 (최대 1분)" (Suspense fallback).
- 토큰은 브라우저로 내려가지 않는다. 브라우저 `confirm()` 대화상자를 쓰지 않는다.
- 커밋 메시지는 Conventional Commits, 본문 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **만료되었거나 훅 이전에 발급된 토큰** (`app_role` 없음) → API 401/403 → 관리자 화면은 서버 오류 대신 "다시 로그인해 주세요"를 보여야 한다. (Task 6 에러 변환 테스트, Task 7 E2E)
2. **데모가 실제 예약 id를 추측해 취소 요청** → 404여야 하고 예약은 그대로여야 한다. (Task 2 테스트)
3. **서명 없는(`alg: none`) 토큰이나 HS256으로 위조한 Supabase 형식 토큰** → 401. (Task 1 테스트)
4. **이미 시작했거나 지난 시간 추가** → 모든 역할에서 422 `SLOT_IN_PAST`. 공개 예약 페이지에 지난 시간이 생기면 안 된다. (Task 3 테스트)
5. **시간 추가 폼의 KST 변환**: Vercel 서버는 UTC로 돈다. `2026-12-10` `10:00` 입력은 `2026-12-10T10:00:00+09:00`이 되어야 한다. (Task 8 단위 테스트)

---

## Part A — visit-booking-api (브랜치 `feat/supabase-admin`)

### Task 1: 출처 컬럼 + Supabase 토큰 인증

**Files:**
- Create: `API/migrations/002_source.sql`
- Modify: `API/src/auth.ts` (`requireAdmin`), `API/src/app.ts` (`AppOptions`), `API/src/config.ts`, `API/src/server.ts`, `API/src/routes/admin.ts` (`adminRoutes` 시그니처), `API/src/db.ts` (`resetDb`는 변경 없음 확인), `API/render.yaml`, `API/.env.example`
- Test: `API/tests/supabaseAuth.test.ts`, `API/tests/helpers.ts`

**Interfaces:**
- Produces:
  - `export type Role = "owner" | "staff" | "demo"`; `export type Actor = { id: string; role: Role }` (`src/auth.ts`)
  - `export type SupabaseAuth = { issuer: string; jwks: JWTVerifyGetKey }` (`src/auth.ts`)
  - `requireAdmin(secret: string, supabase?: SupabaseAuth): RequestHandler` — 성공 시 `res.locals.actor: Actor`
  - `export const actorOf = (res: Response): Actor` (`src/auth.ts`)
  - `AppOptions.supabase?: SupabaseAuth`; `adminRoutes(db, jwtSecret, now, supabase?)`
  - `loadConfig().supabaseUrl: string | undefined`
  - 테스트 헬퍼 (`tests/helpers.ts`): `export const SUPABASE_ISSUER = "https://test.supabase.co/auth/v1"`; `export async function supabaseKeys(): Promise<{ auth: SupabaseAuth; sign(claims: Record<string, unknown>, opts?: { exp?: string; issuer?: string }): Promise<string> }>` — `generateKeyPair("ES256")` + `createLocalJWKSet`. 기본 클레임 `sub`(uuid), `aud: "authenticated"`, 만료 `1h`.
  - `useTestApp(options)`는 그대로 `options.supabase`를 `createApp`에 넘긴다.

- [ ] **Step 1: 마이그레이션 작성** — `002_source.sql`:
  `bookings.source text not null default 'public' check (source in ('public','seed'))`, `bookings.cancelled_by text`, `slots.source text not null default 'admin' check (source in ('admin','demo'))`, 인덱스 `create index bookings_source_id on bookings (source, id desc)`.

- [ ] **Step 2: 실패하는 테스트 작성** (`tests/supabaseAuth.test.ts`; 파일 맨 위에서 `const keys = await supabaseKeys(); const t = useTestApp({ supabase: keys.auth });`)

```ts
it("accepts a Supabase token with a known role", async () => {
  const token = await keys.sign({ app_role: "staff" });
  await t.api().get("/admin/bookings").auth(token, { type: "bearer" }).expect(200);
});
it.each([
  ["no app_role", {}, 403],
  ["unknown app_role", { app_role: "admin" }, 403],
])("rejects a token with %s", async (_n, claims, status) => {
  const res = await t.api().get("/admin/bookings").auth(await keys.sign(claims), { type: "bearer" }).expect(status);
  expect(res.body.error.code).toBe(status === 403 ? "FORBIDDEN" : "UNAUTHORIZED");
});
it("rejects expired, wrong-issuer, foreign-key and unsigned tokens with 401", async () => {
  const other = await supabaseKeys();
  const bad = [
    await keys.sign({ app_role: "owner" }, { exp: "-1m" }),
    await keys.sign({ app_role: "owner" }, { issuer: "https://evil.supabase.co/auth/v1" }),
    await other.sign({ app_role: "owner" }),
    new UnsecuredJWT({ app_role: "owner" }).setIssuer(SUPABASE_ISSUER).setAudience("authenticated").encode(),
  ];
  for (const token of bad) await t.api().get("/admin/bookings").auth(token, { type: "bearer" }).expect(401);
});
it("still accepts the API's own HS256 admin token", async () => {
  await t.api().get("/admin/bookings").auth(await t.token(), { type: "bearer" }).expect(200);
});
```

  같은 파일에 `describe("without SUPABASE_URL")`: `useTestApp()`(supabase 없음)에서 Supabase 토큰 → 401.

- [ ] **Step 3: 실패 확인** — Run: `npm test -- tests/supabaseAuth.test.ts` (API) → Expected: FAIL (`supabaseKeys` 없음)

- [ ] **Step 4: 구현**
  - `requireAdmin`: `decodeProtectedHeader(token).alg`가 `HS256`이면 기존 검증 → actor `{ id: "admin:" + sub, role: "owner" }`. `ES256`이고 `supabase`가 있으면 `jwtVerify(token, supabase.jwks, { algorithms: ["ES256"], issuer, audience: "authenticated" })`. 그 외 · 검증 실패 → 401 `UNAUTHORIZED`. 검증은 됐지만 `app_role`이 세 역할이 아니면 403 `FORBIDDEN`, 메시지 "권한이 없습니다. 다시 로그인해 주세요.".
  - `config.ts`: `supabaseUrl: process.env.SUPABASE_URL?.replace(/\/$/, "") || undefined`.
  - `server.ts`: `supabaseUrl`이 있으면 `{ issuer: \`${url}/auth/v1\`, jwks: createRemoteJWKSet(new URL(\`${url}/auth/v1/.well-known/jwks.json\`)) }`를 `createApp`에 넘긴다.
  - `render.yaml`에 `SUPABASE_URL` (`sync: false`, 주석: "jayeon Supabase 프로젝트 URL. 관리자 화면 토큰 검증용"), `.env.example`에 빈 `SUPABASE_URL=`.

- [ ] **Step 5: 통과 확인** — Run: `npm test && npm run typecheck` → Expected: 전부 PASS (기존 테스트 포함)

- [ ] **Step 6: 커밋** — `git commit -m "feat: Accept Supabase ES256 tokens (JWKS) next to the API's own admin login"`

### Task 2: 역할별 예약 목록 · 취소

**Files:**
- Modify: `API/src/routes/admin.ts`, `API/src/bookings.ts`
- Test: `API/tests/roles.test.ts`

**Interfaces:**
- Consumes: `actorOf(res)`, `supabaseKeys()` (Task 1)
- Produces: 관리자 예약 응답 `AdminBooking = Booking & { source: "public" | "seed"; startsAt: string; endsAt: string; cancelledBy: string | null }` (`toAdminBooking(row)` in `src/bookings.ts`). 공개 `POST /bookings` 응답(`toBooking`)은 바꾸지 않는다.
- 테스트 헬퍼 추가 (`tests/helpers.ts`): `addSeedBooking(slotId: number, status?: "confirmed" | "cancelled"): Promise<number>` — SQL로 `source='seed'` 예약 삽입.

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/roles.test.ts`, 준비: 공개 예약 1건 `publicId`, 시드 예약 1건 `seedId`)

```ts
it("demo lists seed bookings only; staff lists all", async () => {
  const demo = await t.api().get("/admin/bookings").auth(await keys.sign({ app_role: "demo" }), { type: "bearer" }).expect(200);
  expect(demo.body.items.map((b: { id: number }) => b.id)).toEqual([seedId]);
  expect(demo.body.items[0]).toMatchObject({ source: "seed", startsAt: expect.any(String), endsAt: expect.any(String) });
  const staff = await t.api().get("/admin/bookings").auth(await keys.sign({ app_role: "staff" }), { type: "bearer" }).expect(200);
  expect(staff.body.items).toHaveLength(2);
});
it("demo cannot cancel a public booking: 404 and the booking stays confirmed", async () => {
  const res = await t.api().post(`/admin/bookings/${publicId}/cancel`).auth(await keys.sign({ app_role: "demo" }), { type: "bearer" }).expect(404);
  expect(res.body.error.code).toBe("BOOKING_NOT_FOUND");
  expect((await t.db.query("select status from bookings where id = $1", [publicId])).rows[0]).toEqual({ status: "confirmed" });
});
it("records who cancelled", async () => {
  const token = await keys.sign({ app_role: "demo", sub: "11111111-1111-1111-1111-111111111111" });
  const res = await t.api().post(`/admin/bookings/${seedId}/cancel`).auth(token, { type: "bearer" }).expect(200);
  expect(res.body).toMatchObject({ status: "cancelled", cancelledBy: "11111111-1111-1111-1111-111111111111" });
});
```

- [ ] **Step 2: 실패 확인** — Run: `npm test -- tests/roles.test.ts` → FAIL
- [ ] **Step 3: 구현** — 목록 쿼리에 `join slots`와 `($4::boolean = false or b.source = 'seed')` 조건 (`$4 = actor.role === "demo"`). 취소는 `update … where id = $1 and status = 'confirmed' and (… seed 조건) returning *`, 행이 없으면 같은 조건으로 다시 조회하고, 그래도 없으면 404. `cancelled_by = actor.id`. 응답은 `toAdminBooking`.
- [ ] **Step 4: 통과 확인** — Run: `npm test` → PASS (기존 `admin.test.ts`가 응답 모양 변경으로 깨지면 `toMatchObject`로 고친다)
- [ ] **Step 5: 커밋** — `git commit -m "feat: Scope admin bookings by role (demo sees and cancels seed bookings only)"`

### Task 3: 시간 목록 · 추가 · 삭제

**Files:**
- Modify: `API/src/routes/admin.ts`
- Test: `API/tests/slotsAdmin.test.ts`

**Interfaces:**
- Produces:
  - `GET /admin/slots?from&to` (기본 지금~14일, 최대 62일) → `{ items: { id: number; startsAt: string; endsAt: string; source: "admin" | "demo"; booking: { id: number; status: "confirmed" | "cancelled" } | null }[] }`, 시작 시각순. 예약자 이름 · 연락처는 넣지 않는다. 한 시간에 예약 기록이 여러 건이면 `booking`은 확정 건, 없으면 가장 최근 건.
  - `POST /admin/slots` 응답은 그대로 `{ created }`. 데모는 `source='demo'`로 삽입.
  - `DELETE /admin/slots/:id` → 204.
  - 에러 코드: `SLOT_IN_PAST`(422), `DEMO_QUOTA`(429), `SLOT_HAS_BOOKING`(409), `SLOT_NOT_FOUND`(404).

- [ ] **Step 1: 실패하는 테스트 작성** — 다음 이름과 기대값으로:
  - `"lists slots with booking state but no customer data"`: 응답 항목에 `customerName` · `phone` 키가 없음, 예약된 시간의 `booking.status === "confirmed"`.
  - `"rejects a slot that has already started (any role)"`: `startsAt = NOW` → 422 `SLOT_IN_PAST`.
  - `"demo slots are tagged demo and capped at 20 future slots"`: 데모로 20개 추가 → 201 `{ created: 20 }`, 1개 더 → 429 `DEMO_QUOTA`, DB의 `source`가 모두 `demo`. 한 요청이 한도를 넘기면 전부 거절(일부만 넣지 않음).
  - `"demo deletes its own empty slot only"`: 데모 시간 → 204, `source='admin'` 시간 → 404 `SLOT_NOT_FOUND`.
  - `"a slot with any booking record cannot be deleted"`: 취소된 예약만 있는 시간을 staff가 삭제 → 409 `SLOT_HAS_BOOKING`.
- [ ] **Step 2: 실패 확인** — Run: `npm test -- tests/slotsAdmin.test.ts` → FAIL
- [ ] **Step 3: 구현** — 한도 검사와 삽입은 한 문장(CTE)으로: 현재 데모 미래 시간 수 + 새로 넣을 개수 > 20이면 아무것도 넣지 않고 429. 삭제는 `delete from slots s where id = $1 and (데모면 source='demo') and not exists (select 1 from bookings where slot_id = s.id) returning id`; 0행이면 존재 · 권한 · 예약 여부를 조회해 404/409를 고른다.
- [ ] **Step 4: 통과 확인** — Run: `npm test` → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: Add admin slot list and delete, demo slot quota, reject past slots"`

### Task 4: 매일 초기화에 시드 예약 · 데모 시간 반영 + 문서

**Files:**
- Modify: `API/src/demo.ts`, `API/scripts/reset-demo.ts` (출력만), `API/README.md`
- Test: `API/tests/demo.test.ts`

**Interfaces:**
- Produces: `resetDemo(db, now)` 반환값 `{ deletedBookings; deletedSlots; addedSlots; seedBookings: number }`. `export const SEED_BOOKINGS: readonly { customerName: string; phone: string; address: string; memo: string | null; dayIndex: number; cancelled?: boolean }[]` (5건, 전화 `010-0000-0001`~`0005`, `dayIndex`는 `demoSlots(now)`를 KST 날짜로 묶었을 때 몇 번째 날의 10시 시간인지).

- [ ] **Step 1: 실패하는 테스트 작성** — `"recreates 5 seed bookings (1 cancelled) and removes demo slots"`: 데모 시간 1개를 미리 넣고 `resetDemo` → `source='demo'` 시간 0건, `source='seed'` 예약 5건 중 `cancelled` 1건, 반환값 `seedBookings: 5`. `"is idempotent"`: 두 번 실행해도 시드 예약 5건. 기존 테스트의 반환값 기대에 `seedBookings: 5`를 더한다.
- [ ] **Step 2: 실패 확인** — Run: `npm test -- tests/demo.test.ts` → FAIL
- [ ] **Step 3: 구현** — 기존 CTE의 지난 시간 삭제를 `starts_at <= $1 or source = 'demo'`로 넓힌다. 같은 문장의 다른 CTE는 새로 넣은 시간을 볼 수 없으므로, 시드 예약은 **이어지는 두 번째 문장**으로 넣는다: JS에서 `SEED_BOOKINGS`의 시작 시각(KST 10시, `dayIndex`번째 날)을 계산해 `jsonb_array_elements($1) x join slots s on s.starts_at = (x->>'startsAt')::timestamptz`로 삽입. 두 문장 사이가 원자적이지 않아도 된다: 첫 문장이 예약을 모두 지우므로 다시 실행하면 같은 결과가 된다 (idempotent 테스트가 이를 지킨다).
- [ ] **Step 4: README** — 인증 절: "관리자 인증 두 가지 (자체 로그인 HS256 / jayeon Supabase 토큰 ES256 · JWKS)", 역할 표(Global Constraints의 데모 규칙), 새 엔드포인트 3개, `SUPABASE_URL`.
- [ ] **Step 5: 통과 확인** — Run: `npm test && npm run typecheck && npm run build` → PASS
- [ ] **Step 6: 커밋 · PR** — `git commit -m "feat: Reseed demo bookings and drop demo slots in the daily reset"`, push, `gh pr create` (본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). CI 통과 확인.
- [ ] **Step 7: (사용자) 배포 설정** — Render 대시보드 → visit-booking-api → Environment → `SUPABASE_URL` = jayeon의 `NEXT_PUBLIC_SUPABASE_URL` 값. 사용자에게 단계별로 안내하고, PR 머지 · 배포 뒤 `curl $API/health`로 확인. GitHub Actions 초기화를 수동 실행(`gh workflow run demo.yml`)해 시드 예약 5건을 만든다.

## Part B — jayeon-platform (브랜치 `feat/visit-admin`, 스펙 커밋이 있는 `docs/visit-admin-spec`에서 분기)

### Task 5: 역할을 토큰에 넣는 훅

**Files:**
- Create: `JAYEON/supabase/migrations/20261210000001_access_token_hook.sql`
- Modify: `JAYEON/supabase/config.jsonc` (`auth.hook.custom_access_token`)
- Test: `JAYEON/tests/integration/access-token-hook.test.ts`

**Interfaces:**
- Produces: 로그인한 직원의 access token에 `app_role` 클레임 (`owner` | `staff` | `demo`), 프로필이 없으면 클레임 없음.

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/integration/users.ts`의 `createTestUser`로 역할별 사용자를 만들고 `anonClient().auth.signInWithPassword` → `session.access_token`의 payload(`JSON.parse(atob(token.split(".")[1]))`)에서 `app_role`이 역할과 같음. 프로필 없는 사용자는 `app_role`이 `undefined`. 추가로 `anonClient().rpc("custom_access_token_hook", { event: {} })`가 실패(권한 없음)함.
- [ ] **Step 2: 실패 확인** — Run: `npx supabase db reset && npm run test:int -- tests/integration/access-token-hook.test.ts` → FAIL
- [ ] **Step 3: 구현** — Supabase 공식 예시 형태의 `public.custom_access_token_hook(event jsonb) returns jsonb language plpgsql stable`: `profiles.role`을 찾아 있으면 `claims.app_role`을 설정, 없으면 클레임을 넣지 않는다. 권한: `grant usage on schema public to supabase_auth_admin`, `grant execute … to supabase_auth_admin`, `revoke execute … from authenticated, anon, public`, `grant select on public.profiles to supabase_auth_admin`, 정책 `create policy "auth admin reads roles" on public.profiles for select to supabase_auth_admin using (true)`. **`authenticated`의 기존 `profiles` 권한은 건드리지 않는다.** `config.jsonc`에 `"hook": { "custom_access_token": { "enabled": true, "uri": "pg-functions://postgres/public/custom_access_token_hook" } }`.
- [ ] **Step 4: 통과 확인** — Run: `npx supabase stop && npx supabase start` (설정 반영) 후 `npm run test:int` → 전체 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat(auth): Add app_role to access tokens via a custom access token hook"`

### Task 6: 서버 전용 API 클라이언트

**Files:**
- Create: `JAYEON/lib/admin/visits.ts`
- Modify: `JAYEON/lib/visit/api.ts` (`request`를 export), `JAYEON/.env.example` (`VISIT_API_URL=` + 주석)
- Test: `JAYEON/tests/unit/adminVisits.test.ts`

**Interfaces:**
- Consumes: `VisitApiError`, `request` (`lib/visit/api.ts`)
- Produces (`lib/admin/visits.ts`, 첫 줄 `import "server-only"`):
  - 타입 `AdminBooking`(Task 2 응답과 같은 필드), `AdminSlot`(Task 3 응답 항목)
  - `visitApiUrl(): string | null` — `VISIT_API_URL ?? NEXT_PUBLIC_VISIT_API_URL ?? null`
  - `createVisitAdmin(baseUrl: string, token: string)` → `{ listBookings(p: { status?: "confirmed" | "cancelled"; cursor?: string }): Promise<{ items: AdminBooking[]; nextCursor: string | null }>; cancelBooking(id: number): Promise<AdminBooking>; listSlots(): Promise<AdminSlot[]>; addSlots(slots: { startsAt: string; endsAt: string }[]): Promise<{ created: number }>; deleteSlot(id: number): Promise<void> }` — 각 호출 시간 제한 `75_000`ms, 실패는 `VisitApiError`.
  - `getVisitAdmin(): Promise<ReturnType<typeof createVisitAdmin> | null>` — `requireAdmin()` 뒤 `supabase.auth.getSession()`의 `access_token` 사용. URL이 없으면 `null`.
  - `adminVisitMessage(err: unknown): { kind: "relogin" | "retry" | "message"; text: string }`

- [ ] **Step 1: 실패하는 테스트 작성** — `fetch`를 `vi.stubGlobal`로 흉내:
  - `"sends the bearer token and parses bookings"`: 요청 헤더 `authorization === "Bearer tok"`, URL `https://api.test/admin/bookings?status=confirmed`.
  - `adminVisitMessage` 표: 401 · 403 → `{ kind: "relogin", text: "로그인이 만료되었습니다. 다시 로그인해 주세요." }`; status 0 (`TIMEOUT`/`NETWORK`) · 5xx → `kind: "retry"`, `"예약 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."`; 404 `BOOKING_NOT_FOUND` → `"없는 예약입니다."`; 409 · 429 · 422 → `kind: "message"`, API 메시지 그대로.
- [ ] **Step 2: 실패 확인** — Run: `npm run test:unit -- tests/unit/adminVisits.test.ts` → FAIL
- [ ] **Step 3: 구현** (위 인터페이스대로)
- [ ] **Step 4: 통과 확인** — Run: `npm run test:unit && npm run typecheck` → PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat(admin): Add a server-only visit API client that forwards the Supabase token"`

### Task 7: 예약 목록 · 취소 화면 + 가짜 API 서버 E2E

**Files:**
- Create: `JAYEON/app/admin/(panel)/visits/page.tsx`, `JAYEON/app/admin/(panel)/visits/actions.ts`, `JAYEON/components/admin/VisitBookingTable.tsx`, `JAYEON/components/admin/CancelVisitButton.tsx` (클라이언트), `JAYEON/components/admin/VisitApiNotice.tsx`, `JAYEON/tests/e2e/fake-visit-api.mjs`, `JAYEON/tests/e2e/admin-visits.spec.ts`
- Modify: `JAYEON/components/admin/AdminHeader.tsx` (메뉴 `방문 예약` → `/admin/visits`), `JAYEON/playwright.config.ts` (`webServer`를 배열로: 가짜 API `node tests/e2e/fake-visit-api.mjs` 포트 `4100`, Next 서버 env에 `VISIT_API_URL: "http://localhost:4100"`), 관리자 스타일 파일(기존 `admin-*` 클래스 재사용)

**Interfaces:**
- Consumes: `getVisitAdmin`, `adminVisitMessage` (Task 6)
- Produces:
  - `cancelVisit(id: number): Promise<{ ok: true } | { ok: false; message: string }>` (Server Action, 끝나면 `revalidatePath("/admin/visits")`)
  - `<VisitApiNotice kind text />` — `relogin`이면 로그아웃 폼 버튼, `retry`면 현재 주소로 다시 불러오는 링크 "다시 시도".
  - 가짜 API: `/admin/bookings`, `/admin/bookings/:id/cancel`, `/admin/slots` (GET/POST/DELETE)를 메모리 데이터로 응답. Authorization 헤더가 없으면 401. 제어용 `POST /__control { delayMs?: number; failStatus?: number; reset?: true }`.

- [ ] **Step 1: 실패하는 E2E 작성** (`admin-visits.spec.ts`, `loginAsDemo` 뒤, 각 테스트 전에 `/__control {reset:true}`):
  - `"lists bookings in KST with a demo note"`: 헤더 메뉴 `방문 예약` 클릭 → 행에 `12/10(목) 10:00` 형식, 안내 "데모 계정은 시드 예약만 보입니다. 매일 04:00에 초기화됩니다".
  - `"cancels after a second confirming click"`: [취소] → 버튼이 "정말 취소" 로 바뀜 → 클릭 → 행 상태 `취소됨`.
  - `"shows the wake-up message while the API is slow"`: `delayMs: 5000` → "예약 서버를 깨우는 중입니다 (최대 1분)" 보임 → 이후 목록 보임.
  - `"offers retry when the API fails"`: `failStatus: 503` → "다시 시도" 링크, `reset` 후 클릭 → 목록.
  - `"asks to log in again on 401"`: `failStatus: 401` → "로그인이 만료되었습니다" + 로그아웃 버튼.
- [ ] **Step 2: 실패 확인** — Run: `npm run build && npm run test:e2e -- tests/e2e/admin-visits.spec.ts` → FAIL
- [ ] **Step 3: 구현** — 페이지: `requireAdmin()` → 제목 · 상태 필터(`?status=`, 링크 세 개) · 데모 안내 · `<Suspense fallback={<p>예약 서버를 깨우는 중입니다 (최대 1분)</p>}>` 안에 데이터를 부르는 비동기 컴포넌트. 에러는 잡아서 `adminVisitMessage` → `VisitApiNotice`. `getVisitAdmin()`이 `null`이면 "방문 예약 API가 설정되지 않았습니다"만 보여 준다 (테스트 없음, 분기 한 줄). 더 보기는 `?cursor=` 링크. KST 표시는 기존 `lib/admin/format.ts` 방식을 따른다 (`Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", … })`). Suspense fallback이 3초 뒤에만 보이게 할 필요는 없다 — 서버 스트리밍이라 빠르면 바로 교체된다.
- [ ] **Step 4: 통과 확인** — Run: `npm run lint && npm run typecheck && npm run build && npm run test:e2e` → 전체 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat(admin): Add the visit bookings list with cancel, wake-up and retry states"`

### Task 8: 예약 가능 시간 관리 화면

**Files:**
- Create: `JAYEON/app/admin/(panel)/visits/slots/page.tsx`, `JAYEON/components/admin/SlotGrid.tsx`, `JAYEON/components/admin/AddSlotForm.tsx` (클라이언트, `useActionState`), `JAYEON/lib/admin/slotInput.ts`
- Modify: `JAYEON/app/admin/(panel)/visits/actions.ts`, `JAYEON/tests/e2e/admin-visits.spec.ts`
- Test: `JAYEON/tests/unit/slotInput.test.ts`

**Interfaces:**
- Produces:
  - `toSlotInput(date: string, time: string, minutes: number): { startsAt: string; endsAt: string }` — 예: `("2026-12-10", "10:00", 60)` → `{ startsAt: "2026-12-10T10:00:00+09:00", endsAt: "2026-12-10T11:00:00+09:00" }`. `minutes`는 30 · 60 · 90 · 120만.
  - `addSlot(prev, formData): Promise<{ ok: boolean; message: string }>`, `deleteSlot(id: number): Promise<{ ok: true } | { ok: false; message: string }>` (Server Actions, zod로 `date` `^\d{4}-\d{2}-\d{2}$`, `time` `^\d{2}:\d{2}$` 검증, 끝나면 `revalidatePath("/admin/visits/slots")`)

- [ ] **Step 1: 실패하는 단위 테스트** — 위 예시 값, 자정을 넘는 경우 `("2026-12-10", "23:30", 60)` → `endsAt: "2026-12-11T00:30:00+09:00"`, 허용 밖 `minutes` → throw.
- [ ] **Step 2: E2E 추가** — `"adds and deletes a demo slot"`: 시간 관리 탭 → 날짜 · 시각 입력 → [추가] → 그리드에 새 시간 + [삭제] → 삭제 → 사라짐. `"shows the API message when the demo quota is hit"`: 가짜 API가 429 `DEMO_QUOTA` → 그 메시지가 폼 아래 보임. 데모 계정은 `source='admin'` 시간에 [삭제] 버튼이 없음.
- [ ] **Step 3: 실패 확인** — Run: `npm run test:unit -- tests/unit/slotInput.test.ts` → FAIL
- [ ] **Step 4: 구현** — 그리드는 KST 날짜별로 묶는다. `booking`이 있으면 "예약됨"/"취소 이력", 없으면 "비어 있음"과 (권한이 있으면) [삭제] (두 번 누르기 확인). 목록 페이지와 시간 페이지 사이에 탭 링크 두 개.
- [ ] **Step 5: 통과 확인** — Run: `npm run lint && npm run typecheck && npm run test:unit && npm run build && npm run test:e2e` → PASS
- [ ] **Step 6: 커밋** — `git commit -m "feat(admin): Add visit slot management (add, delete, KST grid)"`

### Task 9: 배포 · 문서 · 포트폴리오

**Files:**
- Modify: `JAYEON/README.md` (관리자 기능 · 아키텍처 그림에 "관리자 → Supabase 토큰 → API → JWKS 검증"), `C:/Users/C/OneDrive/Desktop/Frontend/github/xoxoworld/README.md` (jayeon · API 항목에 한 줄)

- [ ] **Step 1: jayeon PR** — push, `gh pr create`, CI 통과 확인 (CI는 로컬 Supabase에 훅 설정이 들어간 `config.jsonc`를 쓴다).
- [ ] **Step 2: (사용자) Supabase 훅 켜기** — 배포 전에 안내: 대시보드 → Authentication → Hooks → "Customize Access Token (JWT) Claims" → Postgres → schema `public`, function `custom_access_token_hook` → 저장. 마이그레이션은 `npx supabase db push`로 먼저 적용 (기존 배포 방식을 따른다).
- [ ] **Step 3: 머지 · 배포 후 실서비스 확인** — 데모 계정으로 https://jayeon-platform.vercel.app/admin/visits 에서 시드 예약 5건, 취소 1건, 시간 추가 · 삭제가 되는지 직접 확인. 실제 방문자 예약이 데모 계정에 보이지 않는지 `/contact/visit`에서 예약 1건을 만들어 확인 후 owner로 취소.
- [ ] **Step 4: 포트폴리오 동기화** — 프로필 README PR (xoxoworld), Notion 포트폴리오 페이지(id `42fc202fe43c8142bbdcdf74ef60424e`)에 "서비스 간 인증(JWKS)" 항목 추가. Notion은 공개 페이지라 바로 반영된다는 점을 보고에 적는다.
- [ ] **Step 5: 커밋** — `git commit -m "docs: Describe visit booking admin and service-to-service auth"`
