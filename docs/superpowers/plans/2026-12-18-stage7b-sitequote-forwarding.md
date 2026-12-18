# Stage 7b: Forward inquiries to sitequote — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every public inquiry saved by jayeon is delivered once to sitequote's `POST /v1/integrations/inquiries`. Delivery happens right after the response, with retries from an UptimeRobot-called URL. The admin screens show the delivery state, and the consent text says the data is shared.

**Architecture:**
- **Delivery state** lives on the `inquiries` row (`forward_*` columns). A DB function claims rows so two senders never send the same row.
- **Pure helpers** in `lib/sitequote/` decide how to send and what state comes next. One orchestrator, `forwardInquiries(deps, opts)`, takes its DB access as dependencies.
- **Service-role DB calls** stay in `lib/supabase/admin.ts`. They are wired into the orchestrator only by the two routes that may use them.
- **Delivery triggers:** the inquiry route delivers through `after()`. The new `GET /api/cron/forward-inquiries` delivers what is due.

**Tech Stack:** Next.js 16.5 route handlers (`after`, `maxDuration`), Supabase Postgres (migration + `security invoker` function), supabase-js, Vitest (unit = jsdom, integration = local Supabase), zod already present.

**Spec:** `../sitequote/docs/superpowers/specs/2026-12-18-stage7-jayeon-integration-design.md`, section "jayeon 쪽" and the "받는 API" contract. sitequote 7a is merged and deployed (sitequote PR #14).

## Global Constraints

- **Inquiry response:** jayeon's response must not change. It answers 201 `{ ok: true }` whatever delivery does. Delivery never throws out of `after()`.
- **Request sent to sitequote:**
  - URL: `POST {SITEQUOTE_API_URL}/v1/integrations/inquiries`
  - Headers:
    - `Authorization: Bearer {SITEQUOTE_INTEGRATION_KEY}`
    - `Idempotency-Key: <inquiry id>`
    - `X-Request-Id: jy-<uuid>` (same pattern as `lib/admin/visits.ts`)
    - `Content-Type: application/json`
  - Body: `{ name, phone, category?, region?, description }`
    - `category` = `categoryLabel(code)`, omitted when the code is null.
    - `region` = `area`, omitted when null.
    - `description` = `detail`.
- **Wait limit:** 75 s per send (`AbortSignal.timeout(75_000)`). Both routes set `export const maxDuration = 90`.
- **Results:**
  - 201 or 200 → `sent`. Set `forwarded_at`, clear `forward_error`.
  - 400, 401, 403, 413 or 422 → `failed` at once, and log a warning.
  - 429, 5xx, any other status, timeout or network error → retry.
    - Attempts go up by one.
    - The next try waits for the attempt's backoff: 5 min, 15 min, 1 h, 3 h, 6 h, 12 h.
    - For a 429, use `Retry-After` (seconds) instead when it is longer.
    - The 7th failed attempt → `failed`.
- **`forward_error` codes:** `http_<status>`, `timeout`, `network`, at most 40 characters.
- **No configuration:** if `SITEQUOTE_API_URL` or `SITEQUOTE_INTEGRATION_KEY` is unset, nothing is claimed or sent, and rows stay `pending`.
- **Claiming:** a row is claimed by moving `forward_next_at` to now + 2 min, only if it is `pending` and due. The cron claims at most 5 rows, oldest due first.
- **Cron route:**
  - `GET /api/cron/forward-inquiries?key=<FORWARD_CRON_SECRET>`.
  - A wrong key, a missing key or an unset secret → 404. The key is compared in constant time.
  - Otherwise it always answers 200 `{ due, sent, retried, failed }`.
  - With nothing due it makes no outbound call.
- **Which rows are delivered:** only `source = 'public'` rows made after this migration start as `pending`. Seed rows and existing public rows keep `forward_status = null` and are never sent.
- **Service role:** `lib/supabase/admin.ts` stays the only module that holds the key. Its importers become exactly `app/api/inquiries/route.ts` and `app/api/cron/forward-inquiries/route.ts`, and `serviceRoleIsolation.test.ts` is updated to that list.
- **Logs:** never log the name, phone, detail or the key. Log only the inquiry id, request id, status, error code and duration.
- **Admin labels:**
  - `sent` → `전달됨`
  - `pending` → `대기` when attempts are 0, otherwise `대기 (n회 시도)`
  - `failed` → `실패 (<code>)`
  - `null` → no label (`-` in the table)
- **Consent text:** the contact form label becomes `개인정보 수집 및 이용에 동의합니다. (상담 목적, 상담 완료 후 파기) 이름 · 전화번호는 일부를 가린 상태로 견적 관리 데모(sitequote)에 함께 전달됩니다.` It must still match `/개인정보 수집/`.

## Review Focus

1. **The visitor's response must not wait on sitequote.** A send that hangs (sleeping Render) must not delay the 201. This is pinned by a route unit test: the `after` callback is captured, not awaited, and the response is already 201.
2. **The `after()` send and the cron run start together on the same row.** Only one of them sends. This is pinned by an integration test that runs two claims in parallel and expects exactly one to get the row.
3. **sitequote's demo limit answers 429 with `Retry-After: 50000`.** The next try waits 50000 s, not the 5-minute backoff. This is pinned by a unit test in Task 2.
4. **A wrong or missing cron key gives no hint that the URL exists.** The answer is 404 with an empty body, and nothing is claimed. This is pinned in Task 4.
5. **A seed inquiry, or a public inquiry from before this release, is never sent.** This is pinned by integration tests in Task 1 and Task 4.

---

## File structure

- `supabase/migrations/20261218000001_inquiry_forwarding.sql`: columns, an index, the new `submit_inquiry`, and `claim_inquiry_forwards`.
- `lib/sitequote/outcome.ts`: pure. Maps a send result to the next row state.
- `lib/sitequote/client.ts`: builds the request and sends it once, returning a `SendResult`.
- `lib/sitequote/forward.ts`: the orchestrator. It takes `claim`, `save`, `send` and `now` as dependencies.
- `lib/supabase/admin.ts`: gains `claimForwards` and `saveForward`. It already has `submitInquiry`.
- `app/api/inquiries/route.ts`: `after()` delivery, `maxDuration`.
- `app/api/cron/forward-inquiries/route.ts`: new.
- `lib/admin/forward.ts`: `forwardLabel()`. Also `lib/admin/inquiries.ts` (select + type), `components/admin/InquiryTable.tsx`, `app/admin/(panel)/inquiries/[id]/page.tsx`.
- `components/contact/ContactForm.tsx`: the consent text.
- `.env.example`, `README.md`.

### Task 1: Database: forwarding columns, pending on submit, claim function

**Files:**
- Create: `supabase/migrations/20261218000001_inquiry_forwarding.sql`
- Test: `tests/integration/inquiry-forwarding.test.ts`

**Interfaces:**
- Produces, on columns of `public.inquiries`:
  - `forward_status text null`, check `in ('pending','sent','failed')`
  - `forward_attempts int not null default 0`, check `>= 0`
  - `forward_next_at timestamptz null`
  - `forward_error text null`, check `char_length <= 40`
  - `forwarded_at timestamptz null`
  - Partial index `inquiries_forward_due_idx on (forward_next_at) where forward_status = 'pending'`
- Produces: `submit_inquiry(...)`, same signature and return as now. The inserted row gets `forward_status = 'pending'` and `forward_next_at = now()`.
- Produces: `public.claim_inquiry_forwards(p_id uuid default null, p_limit int default 5) returns table (id uuid, name text, phone text, category text, area text, detail text, forward_attempts int)`.
  - `security invoker`, `set search_path = ''`.
  - Execute is revoked from public, anon and authenticated, and granted to service_role.
  - It sets `forward_next_at = now() + interval '2 minutes'` on rows that are `pending`, have `forward_next_at <= now()`, and match `id = p_id` when `p_id` is given.
  - It takes at most `p_limit` rows, ordered by `forward_next_at`, using `for update skip locked` in the selecting subquery, and returns the claimed rows.
- No grant changes are needed. `authenticated` already has table-level `select` on `inquiries`, so admins read the new columns. Column `update` stays limited to `status, assignee_id`.

- [ ] **Step 1: Write the failing integration tests** in `tests/integration/inquiry-forwarding.test.ts`. Use `serviceClient()` from `./helpers` and the `FIXTURE_PREFIX` naming of `inquiries-api.test.ts`, deleting the rows in `afterAll`.

```ts
it("submit_inquiry stores public inquiries as pending and due now", async () => {
  // rpc submit_inquiry with a unique ip hash → row has forward_status 'pending',
  // forward_attempts 0, forward_next_at within 5 s of now
});
it("a claim takes a due row once; a parallel claim gets nothing", async () => {
  const id = await submit();
  const [a, b] = await Promise.all([claim(id), claim(id)]);
  expect([a.length, b.length].sort()).toEqual([0, 1]);
  // row's forward_next_at is ~2 minutes ahead
});
it("rows that are not due, not pending, or seed are never claimed", async () => {
  // insert source='seed' row (forward_status null), a pending row with forward_next_at = now()+1h,
  // and a 'sent' row → claim_inquiry_forwards(p_id) returns [] for each; claim(null, 50) contains none of them
});
it("anon and authenticated cannot call claim_inquiry_forwards", async () => {
  // anon client rpc → error (permission denied)
});
```

- [ ] **Step 2: Run and see them fail.**
  - Run: `npm run test:int -- inquiry-forwarding`
  - Expected: FAIL. The column `forward_status` does not exist, and the function is not found.

- [ ] **Step 3: Write the migration.**
  - Add the columns and the index.
  - Recreate `submit_inquiry` from `20261209000002_submit_inquiry.sql`. The only change is the insert, which also sets `forward_status = 'pending'` and `forward_next_at = now()`. Keep its revoke and grant lines.
  - Add `claim_inquiry_forwards` with its revoke and grant lines.
  - Existing rows are not touched.

- [ ] **Step 4: Apply and pass.**
  - Run: `npx supabase migration up --local`, then `npm run test:int -- inquiry-forwarding`
  - Expected: PASS (4)

- [ ] **Step 5: Run the existing DB suites.**
  - Run: `npm run test:int`
  - Expected: all pass. `reset.test.ts` and `rls-inquiries.test.ts` are unchanged.

- [ ] **Step 6: Commit.** `feat(db): Track forwarding state on inquiries`

### Task 2: Send and decide: client and outcome

**Files:**
- Create: `lib/sitequote/outcome.ts`, `lib/sitequote/client.ts`
- Test: `tests/unit/sitequoteOutcome.test.ts`, `tests/unit/sitequoteClient.test.ts`

**Interfaces:**
- Produces in `outcome.ts`:

```ts
export type SendResult =
  | { kind: "http"; status: number; retryAfterSec: number | null }
  | { kind: "timeout" }
  | { kind: "network" };
export type ForwardUpdate = {
  forward_status: "sent" | "pending" | "failed";
  forward_attempts: number;
  forward_next_at: string | null;   // ISO; null when sent or failed
  forward_error: string | null;
  forwarded_at: string | null;      // ISO when sent
};
export const BACKOFF_MS: readonly number[]; // [5m, 15m, 1h, 3h, 6h, 12h]
export const MAX_ATTEMPTS = 7;
export function nextForwardState(result: SendResult, previousAttempts: number, now: Date): ForwardUpdate;
```

- Produces in `client.ts`:

```ts
export type ForwardInquiry = { id: string; name: string; phone: string; category: string | null; area: string | null; detail: string; forward_attempts: number };
export type SitequoteConfig = { url: string; key: string };
export function sitequoteConfig(env?: NodeJS.ProcessEnv): SitequoteConfig | null; // null unless both set; url without trailing "/"
export function sendToSitequote(inquiry: ForwardInquiry, config: SitequoteConfig, opts?: { timeoutMs?: number; fetch?: typeof fetch }): Promise<SendResult>;
```

- How `sendToSitequote` behaves:
  - It never throws.
  - An abort whose `name` is `TimeoutError` → `{kind:"timeout"}`.
  - Any other thrown error → `{kind:"network"}`.
  - `retryAfterSec` is parsed from `Retry-After` as a non-negative integer, otherwise null.
  - It logs one line: `log.info` on 2xx, otherwise `log.warn`. Fields are `{ inquiryId, requestId, status|kind, durationMs }` only.

- [ ] **Step 1: Write the failing outcome tests** (`tests/unit/sitequoteOutcome.test.ts`, `now = new Date("2026-12-18T00:00:00Z")`):

```ts
it.each([201, 200])("%i is sent", (status) => {
  expect(nextForwardState({ kind: "http", status, retryAfterSec: null }, 2, now))
    .toEqual({ forward_status: "sent", forward_attempts: 3, forward_next_at: null, forward_error: null, forwarded_at: now.toISOString() });
});
it.each([400, 401, 403, 413, 422])("%i fails at once", (status) => {
  expect(nextForwardState({ kind: "http", status, retryAfterSec: null }, 0, now))
    .toMatchObject({ forward_status: "failed", forward_attempts: 1, forward_next_at: null, forward_error: `http_${status}` });
});
it("retries 503, a timeout and a network error on the backoff ladder", () => {
  // attempts 0 → next in 5 min ("http_503"); attempts 1 + timeout → 15 min ("timeout"); attempts 5 + network → 12 h ("network")
});
it("the seventh failure is final", () => {
  expect(nextForwardState({ kind: "timeout" }, 6, now)).toMatchObject({ forward_status: "failed", forward_attempts: 7, forward_next_at: null, forward_error: "timeout" });
});
it("a 429 waits for Retry-After when it is longer than the backoff", () => {
  expect(nextForwardState({ kind: "http", status: 429, retryAfterSec: 50_000 }, 0, now).forward_next_at)
    .toBe(new Date(now.getTime() + 50_000_000).toISOString());
  expect(nextForwardState({ kind: "http", status: 429, retryAfterSec: 10 }, 0, now).forward_next_at)
    .toBe(new Date(now.getTime() + 5 * 60_000).toISOString());
});
```

- [ ] **Step 2: Write the failing client tests** (`tests/unit/sitequoteClient.test.ts`, with an injected fake `fetch`):

```ts
it("sends the mapped body with key, idempotency key and request id", async () => {
  // inquiry { id: "i1", category: "steel", area: "서울 강남구", detail: "..." }
  // → POST https://sq.example/v1/integrations/inquiries, body
  //   { name, phone, category: "철골 · 판넬 공사", region: "서울 강남구", description: detail },
  //   headers Authorization "Bearer sq_test", Idempotency-Key "i1", X-Request-Id /^jy-[0-9a-f-]{36}$/
});
it("omits category and region when they are null", async () => { /* body has no such keys */ });
it("reports status and Retry-After", async () => { /* 429 + "Retry-After: 120" → { kind:"http", status:429, retryAfterSec:120 } */ });
it("reports a timeout and a network error without throwing", async () => {
  // fetch rejects with new DOMException("t", "TimeoutError") → { kind: "timeout" }; rejects TypeError → { kind: "network" }
});
it("sitequoteConfig is null unless both values are set, and trims a trailing slash", () => {});
it("never logs the name, phone or key", async () => { /* spy console.*; joined output has none of them */ });
```

- [ ] **Step 3: Run and see them fail.**
  - Run: `npm run test:unit -- sitequote`
  - Expected: FAIL (the modules are missing).

- [ ] **Step 4: Implement `outcome.ts` and `client.ts`** to the interfaces above. The permanent statuses are a `Set([400,401,403,413,422])`. On a retry, the delay is `BACKOFF_MS[previousAttempts]`.

- [ ] **Step 5: Pass.**
  - Run: `npm run test:unit -- sitequote`
  - Expected: PASS

- [ ] **Step 6: Commit.** `feat: Decide and send sitequote deliveries`

### Task 3: Orchestrator and DB wiring

**Files:**
- Create: `lib/sitequote/forward.ts`
- Modify: `lib/supabase/admin.ts`
- Test: `tests/unit/sitequoteForward.test.ts`

**Interfaces:**
- Consumes: Task 2's `SendResult`, `ForwardUpdate`, `nextForwardState`, `ForwardInquiry`, `SitequoteConfig`, `sendToSitequote`, `sitequoteConfig`.
- Produces in `forward.ts`:

```ts
export type ForwardDeps = {
  claim: (opts: { id?: string; limit: number }) => Promise<ForwardInquiry[]>;
  save: (id: string, update: ForwardUpdate) => Promise<void>;
  send: (inquiry: ForwardInquiry, config: SitequoteConfig) => Promise<SendResult>;
  now: () => Date;
};
export type ForwardSummary = { due: number; sent: number; retried: number; failed: number };
export function forwardInquiries(deps: ForwardDeps, opts: { id?: string; limit: number; config: SitequoteConfig | null }): Promise<ForwardSummary>;
```

- How `forwardInquiries` behaves:
  - When `config` is null, it returns all zeros without calling `claim`.
  - Otherwise it claims, sends every claimed row in parallel, computes `nextForwardState(result, row.forward_attempts, now())`, and saves.
  - It counts by the resulting status: `sent` → sent, `pending` → retried, `failed` → failed.
  - A failed `save` or `claim` is logged with `log.error` and does not reject. It never rejects.
- Produces in `admin.ts`:
  - `claimForwards(opts: { id?: string; limit: number }): Promise<ForwardInquiry[]>` calls rpc `claim_inquiry_forwards` with `{ p_id: opts.id ?? null, p_limit: opts.limit }` and throws on error.
  - `saveForward(id: string, update: ForwardUpdate): Promise<void>` does `update(update).eq("id", id)` and throws on error.
  - Both use the existing `serviceClient()`.

- [ ] **Step 1: Write failing tests with fake deps.**
  - "with no config nothing is claimed or sent"
  - "sends each claimed row and saves its next state, counting sent/retried/failed": three rows answered 201, 503 and 422 give `{ due: 3, sent: 1, retried: 1, failed: 1 }`, and `save` is called with the matching `forward_status` values.
  - "passes the id and limit to claim"
  - "a save that throws is logged and the summary still returns"

- [ ] **Step 2: Run and see them fail.**
  - Run: `npm run test:unit -- sitequoteForward`
  - Expected: FAIL

- [ ] **Step 3: Implement** `forward.ts` and the two `admin.ts` functions. Keep the header comment of `admin.ts` true: it now exposes three operations for the two routes.

- [ ] **Step 4: Pass.**
  - Run: `npm run test:unit -- sitequoteForward`
  - Expected: PASS

- [ ] **Step 5: Commit.** `feat: Forward claimed inquiries to sitequote`

### Task 4: Routes: deliver after the response, and the cron URL

**Files:**
- Modify: `app/api/inquiries/route.ts`, `tests/unit/inquiriesRoute.test.ts`, `tests/unit/serviceRoleIsolation.test.ts`, `tests/integration/inquiries-api.test.ts`
- Create: `app/api/cron/forward-inquiries/route.ts`, `tests/unit/forwardCronRoute.test.ts`, `tests/integration/forward-cron.test.ts`

**Interfaces:**
- Consumes: `forwardInquiries`, `sitequoteConfig`, `sendToSitequote` (Tasks 2–3), and `claimForwards`, `saveForward` (Task 3).
- **Inquiry route** (`app/api/inquiries/route.ts`):
  - It adds `export const maxDuration = 90`.
  - After `result.ok`, it calls `after(() => forwardInquiries(deps, { id: result.id, limit: 1, config: sitequoteConfig() }))` before returning the same 201 `{ ok: true }`.
  - `deps` = `{ claim: claimForwards, save: saveForward, send: sendToSitequote, now: () => new Date() }`.
  - The honeypot path does not call `after`.
- **Cron route** (`app/api/cron/forward-inquiries/route.ts`):
  - It exports `GET(request: Request)` and `maxDuration = 90`.
  - It reads `key` from `new URL(request.url).searchParams`.
  - It answers `new Response(null, { status: 404 })` unless `FORWARD_CRON_SECRET` is set and `timingSafeEqual(sha256(key), sha256(secret))`.
  - Otherwise it runs `forwardInquiries(deps, { limit: 5, config: sitequoteConfig() })` and answers `Response.json(summary)` with 200 and `Cache-Control: no-store`.
- **Tests:** they mock `next/server`'s `after` to capture callbacks, `vi.mock("next/server", async (orig) => ({ ...(await orig()), after: (fn) => captured.push(fn) }))`, because `after` needs a request scope.

- [ ] **Step 1: Write the failing unit tests.**
  - In `inquiriesRoute.test.ts`, with `submitInquiry` mocked to return `{ ok: true, id: "i1" }`:
    - "answers 201 before delivery runs, and schedules one delivery for that inquiry". The response is 201, exactly one callback is captured, and running it calls a mocked `forwardInquiries` with `{ id: "i1", limit: 1 }`.
    - "the honeypot and failed saves schedule nothing".
    - "a delivery that never settles does not hold the response". With a `forwardInquiries` mock that never resolves, `await post(...)` still resolves to 201.
  - In `forwardCronRoute.test.ts`:
    - "404 with an empty body for a missing key, a wrong key, or no secret; nothing claimed"
    - "the right key runs one batch of 5 and answers its counts with 200 and no-store"
  - In `serviceRoleIsolation.test.ts`, the first test's expected list becomes `["app/api/cron/forward-inquiries/route.ts", "app/api/inquiries/route.ts"]`, sorted.

- [ ] **Step 2: Write the failing integration tests.**

  In `tests/integration/forward-cron.test.ts`:
  - Use the real DB and the real routes. Stub only the global `fetch` for the sitequote origin with `vi.stubGlobal`, and pass Supabase calls through to the original fetch.
  - Stub the env values `SITEQUOTE_API_URL=https://sq.test` and `SITEQUOTE_INTEGRATION_KEY=sq_test`.

  Tests:
  - "201 from sitequote marks the inquiry sent". Submit through `POST /api/inquiries`, run the captured `after` callback, and the row is `sent` with `forwarded_at` set.
  - "422 marks it failed with http_422"
  - "503 leaves it pending, attempt 1, due in about 5 minutes"
  - "a timeout leaves it pending with error timeout". The stub rejects with a `TimeoutError` DOMException.
  - "the cron URL sends what is due and leaves the rest". Set one row's `forward_next_at` to the past through `serviceClient()`. GET with the right key returns `{ due: ≥1 }`, and that row becomes `sent`.
  - "with nothing due the cron URL makes no call to sitequote". First mark this run's rows as sent, then assert there are no stub calls whose URL starts with `https://sq.test`. Other runs' leftover pending rows must not exist: clean `FIXTURE_PREFIX` rows in `beforeAll`.
  - "a public inquiry from before this release (forward_status null) is never sent"

  In `inquiries-api.test.ts`: add the `next/server` mock so the existing test keeps passing. Without env config the captured callback is not run.

- [ ] **Step 3: Run and see them fail.**
  - Run: `npm run test:unit -- inquiriesRoute forwardCronRoute serviceRoleIsolation && npm run test:int -- forward-cron`
  - Expected: FAIL

- [ ] **Step 4: Implement both routes** as described above.

- [ ] **Step 5: Pass, then run the full unit and integration suites.**
  - Run: `npm run test:unit && npm run test:int`
  - Expected: all pass

- [ ] **Step 6: Commit.** `feat: Deliver inquiries to sitequote after the response and on a schedule`

### Task 5: Admin delivery state and the consent line

**Files:**
- Create: `lib/admin/forward.ts`
- Modify: `lib/admin/inquiries.ts`, `components/admin/InquiryTable.tsx`, `app/admin/(panel)/inquiries/[id]/page.tsx`, `components/contact/ContactForm.tsx`
- Test: `tests/unit/adminForward.test.ts`, `tests/unit/ContactForm.test.tsx`

**Interfaces:**
- Produces: `forwardLabel(row: { forward_status: string | null; forward_attempts: number; forward_error: string | null }): string | null`, with the labels from Global Constraints.
- `InquiryRow` gains `forward_status: "pending" | "sent" | "failed" | null`, `forward_attempts: number` and `forward_error: string | null`. `SELECT` adds the three columns.
- **Table:** a column `sitequote` after 상태, shown when not `compact`. The cell is `forwardLabel(r) ?? "-"`.
- **Detail page:** a `<dt>sitequote</dt><dd>…</dd>` pair after 담당자, rendered only when `forwardLabel` is not null.

- [ ] **Step 1: Write failing tests.**
  - `adminForward.test.ts` checks every label:
    - `sent` → `전달됨`
    - pending with 0 attempts → `대기`
    - pending with 2 attempts → `대기 (2회 시도)`
    - failed with `http_422` → `실패 (http_422)`
    - null → `null`
  - `ContactForm.test.tsx` adds a check that the consent label contains `sitequote` and `일부를 가린 상태로`.

- [ ] **Step 2: Run and see them fail.**
  - Run: `npm run test:unit -- adminForward ContactForm`
  - Expected: FAIL

- [ ] **Step 3: Implement** the label helper, the select and type, the table column, the detail row, and the consent text exactly as in Global Constraints.

- [ ] **Step 4: Pass and typecheck.**
  - Run: `npm run test:unit && npm run typecheck && npm run lint`
  - Expected: clean

- [ ] **Step 5: Commit.** `feat: Show sitequote delivery in the admin and tell visitors in the consent text`

### Task 6: Docs, env example, full check

**Files:**
- Modify: `.env.example`, `README.md`

- [ ] **Step 1: Update `.env.example`.** Add `SITEQUOTE_API_URL=`, `SITEQUOTE_INTEGRATION_KEY=` and `FORWARD_CRON_SECRET=` under a comment. The comment says:
  - These are server only, and optional.
  - Without them inquiries stay pending and nothing is sent.
  - The cron secret goes in the UptimeRobot URL.
  - `SUPABASE_SERVICE_ROLE_KEY`'s comment also names the cron route.

- [ ] **Step 2: Add a README section `## 7단계: sitequote 연동`** after 6단계. Cover:
  - The flow (a mermaid diagram like the spec's).
  - What is sent.
  - That sitequote masks the demo company's data at ingest.
  - The states and the retry ladder.
  - The cron URL and UptimeRobot.
  - The env values.
  - That old and seed inquiries are not sent.

  Also make these updates:
  - In `### 공개 문의 API`, add one line: after saving, it delivers to sitequote in the background, and the response does not change.
  - In `### service role을 어디서 왜 쓰나`, the importers are now two routes, and the module exposes three operations.

- [ ] **Step 3: Run the full check.**
  - Run: `npm run lint && npm run typecheck && npm run test:unit && npm run test:int && npm run build`
  - Expected: all pass

- [ ] **Step 4: Run e2e.**
  - Run: `npm run test:e2e`
  - Expected: all pass. The contact flow is unchanged, and without env config nothing is sent.

- [ ] **Step 5: Commit.** `docs: Describe the sitequote integration`

## After merge (user steps, from the spec's deploy order)

1. Apply the migration to production Supabase (`npx supabase db push`) **before** merging. The old code ignores the new columns, and the new `submit_inquiry` is compatible.
2. Add three values to jayeon's Vercel env (Production):
   - `SITEQUOTE_API_URL=https://sitequote-api.onrender.com`
   - `SITEQUOTE_INTEGRATION_KEY=<the key made in 7a>`
   - `FORWARD_CRON_SECRET=<new random value>`
3. Merge, so Vercel deploys.
4. Add an UptimeRobot HTTP monitor every 5 minutes on `https://<jayeon domain>/api/cron/forward-inquiries?key=<secret>`.
5. Live check:
   - Leave an inquiry on jayeon. It shows up masked in the sitequote demo within 1–2 minutes, and jayeon's admin says 전달됨.
   - Repeat once while sitequote is asleep.
6. Docs: profile README and the Notion portfolio. A blog post is optional.
