# 방문 예약 페이지 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** jayeon 사이트에서 visit-booking-api로 현장 방문을 예약하는 `/contact/visit` 페이지를 만든다. 데모가 매일 초기화되고 낮에는 서버를 깨워 두도록 한다.

**Architecture:**
- API 저장소: 단일 SQL 문(데이터 변경 CTE)으로 데모를 초기화하는 `resetDemo`를 만들고, GitHub Actions가 예약 실행(초기화 · keep-alive)한다.
- jayeon: 순수 함수(`lib/visit/*`)와 클라이언트 컴포넌트(`VisitBooking`)로 나눈다. 브라우저가 API를 직접 호출한다. API 주소는 페이지가 prop으로 넘겨서 테스트할 수 있게 한다.

**Tech Stack:**
- API: Express 5 · pg/PGlite · Vitest
- jayeon: Next 16 (App Router, cacheComponents) · React · Vitest + Testing Library · Playwright

**Spec:** `docs/superpowers/specs/2026-12-08-visit-booking-design.md`

## Global Constraints

- 표시 시간대는 항상 `Asia/Seoul`이다. 방문자 컴퓨터의 시간대를 쓰지 않는다.
- 데모 방문 시간: KST 기준 오늘부터 14일, 평일 10 · 13 · 15시, 각 1시간, 이미 지난 시각 제외.
- 초기화 실행: 매일 `0 19 * * *` (04:00 KST)
- keep-alive 실행: `*/10 23,0-12 * * *` (08:00–21:50 KST), `curl -fsS --max-time 90 <API>/health`
- 슬롯 조회 대기: 최대 75초. 3초가 지나면 "예약 서버를 준비하고 있어요 (최대 1분)"
- 환경변수 `NEXT_PUBLIC_VISIT_API_URL`. 없으면 "온라인 방문 예약을 준비 중입니다" + 전화 상담 안내
- 데모 안내 문구: "포트폴리오 데모입니다. 입력하신 정보는 매일 새벽 4시에 삭제됩니다."
- 완료 문구 형식: "12월 10일(수) 13:00 방문 예약이 확정되었습니다." + "예약번호 #<id>"
- 클라이언트 검증은 API와 같게 한다.
  - 이름 1–50
  - 연락처 `^0\d{1,2}-?\d{3,4}-?\d{4}$`
  - 주소 1–200
  - 요청 사항 ≤1000 (선택)
  - 개인정보 동의 필수 (클라이언트 전용)
- 비밀값(Neon URL, 관리자 비밀번호)은 출력하지 않는다. 커밋에도 넣지 않는다.

## Review Focus

1. **다른 시간대의 방문자 · 자정 경계**: `2026-12-09T15:30Z`는 12/10(목) 00:30 KST로 묶여야 한다. → Task 3 `groupSlotsByKstDate` 테스트
2. **새벽 4시 초기화 중 예약**: 고른 시간이 사라져 `SLOT_NOT_FOUND`(404)가 오면 `SLOT_TAKEN`처럼 목록을 새로고침해야 한다. → Task 3 `describeError` 테스트, Task 4 컴포넌트 테스트
3. **제출 중 네트워크가 끊기고 같은 내용으로 다시 제출**: 같은 `Idempotency-Key`를 써야 한다. 내용을 바꾸면 새 키를 쓴다. → Task 3 `nextIdempotencyKey`, Task 4 테스트
4. **예약 가능한 시간이 하나도 없음** (모두 마감, 또는 빈 목록): "현재 예약 가능한 시간이 없습니다" + 전화 안내 → Task 4 테스트
5. **서버가 75초 안에 깨어나지 못함**: "다시 시도" 버튼이 나오고, 누르면 다시 조회해야 한다. → Task 4 테스트

---

## Part 1 — visit-booking-api (`C:\Users\C\OneDrive\Desktop\Frontend\github\visit-booking-api`, 브랜치 `feat/demo-reset`)

### Task 1: `demoSlots` · `resetDemo` + 스크립트

**Files:**
- Create: `src/demo.ts`, `scripts/reset-demo.ts`, `tests/demo.test.ts`
- Modify: `scripts/seed-slots.ts` (자체 계산 대신 `demoSlots` 사용), `package.json` (`"reset-demo": "tsx scripts/reset-demo.ts"`)

**Interfaces:**
- Produces:
  - `demoSlots(now: Date): { startsAt: string; endsAt: string }[]`
  - `resetDemo(db: Db, now: Date): Promise<{ deletedBookings: number; deletedSlots: number; addedSlots: number }>`

- [ ] **Step 1: 실패하는 테스트 작성** (`tests/demo.test.ts`)
  - 기존 `useTestApp()`과 `t.addSlot`, `booking()`을 쓴다.
  - `demoSlots(new Date("2026-12-08T16:30:00Z"))` (= 12/9 수 01:30 KST)
    - 첫 항목은 `2026-12-09T01:00:00.000Z` (12/9 10:00 KST)
    - 14일 범위 안의 평일 10일 × 3개 = 30개
    - 토 · 일(12/12, 12/13, 12/19, 12/20)은 없음
    - 모든 `endsAt - startsAt`은 1시간
  - `demoSlots(new Date("2026-12-09T05:00:00Z"))` (= 12/9 14:00 KST): 당일 10 · 13시는 빠지고 15시(`2026-12-09T06:00:00.000Z`)부터 시작
  - `resetDemo`: 지난 슬롯 1개(-2h), 예약이 있는 미래 슬롯 1개를 넣고 실행한다.
    - 결과가 `{ deletedBookings: 1, deletedSlots: 1, addedSlots: <demoSlots 개수 - 겹치는 수> }`
    - `select count(*) from bookings` = 0
    - 지난 슬롯은 없고, 미래 슬롯은 남음
  - `resetDemo`를 두 번 실행하면 두 번째는 `{ deletedBookings: 0, deletedSlots: 0, addedSlots: 0 }`
- [ ] **Step 2: 실행해서 실패 확인**: `npx vitest run tests/demo.test.ts` → `demo.ts` 없음으로 FAIL
- [ ] **Step 3: `src/demo.ts` 구현**
  - `demoSlots`: KST 날짜는 `now + 9h`의 UTC 날짜 부분으로 구한다. 0–13일 뒤까지 돌면서 KST 요일이 평일이면 `Date.UTC(y, m, d, hourKst - 9)`로 만든다. `start <= now`는 뺀다.
  - `resetDemo`: **SQL 한 문장**(데이터 변경 CTE)으로 원자적으로 처리한다. pg Pool은 쿼리마다 연결이 달라서 `begin`/`commit`을 나눠 보낼 수 없다.
    ```sql
    with b as (delete from bookings returning 1),
         s as (delete from slots where starts_at <= $1 returning 1),
         i as (insert into slots (starts_at, ends_at)
               select (x->>'startsAt')::timestamptz, (x->>'endsAt')::timestamptz
                 from jsonb_array_elements($2::jsonb) x
               on conflict (starts_at) do nothing returning 1)
    select (select count(*) from b)::int as "deletedBookings",
           (select count(*) from s)::int as "deletedSlots",
           (select count(*) from i)::int as "addedSlots"
    ```
- [ ] **Step 4: 테스트 통과 확인**: `npm test` → 전체 PASS (기존 33개 + 새 테스트)
- [ ] **Step 5: 스크립트**
  - `scripts/reset-demo.ts`: `loadConfig` → `openDb` → `migrate` → `resetDemo(db, new Date())` → 결과를 `console.log` → `close`
  - `seed-slots.ts`는 `demoSlots(new Date())`를 넣는 방식으로 바꾼다.
- [ ] **Step 6: 로컬 확인**: `PGLITE_DIR=<scratchpad>/pglite-reset JWT_SECRET=<32자> npm run reset-demo`를 두 번 실행 → 두 번째는 0 · 0 · 0
- [ ] **Step 7: 커밋** `feat: Add daily demo reset (bookings cleared, slots refilled in KST)`

### Task 2: 예약 실행 워크플로 + 비밀값 + README

**Files:**
- Create: `.github/workflows/demo.yml`
- Modify: `README.md` (배포 섹션: 데모 초기화 · keep-alive · 60일 비활성 주의)

**Interfaces:**
- Consumes: `npm run reset-demo` (Task 1)

- [ ] **Step 1: `demo.yml` 작성**
  - `on.schedule`: `0 19 * * *`, `*/10 23,0-12 * * *`
  - `workflow_dispatch`, `concurrency: demo`
  - job `reset`
    - `if: github.event_name == 'workflow_dispatch' || github.event.schedule == '0 19 * * *'`
    - checkout → setup-node 24 (npm cache) → `npm ci` → `npm run reset-demo`
    - env: `DATABASE_URL: ${{ secrets.DATABASE_URL }}`, `JWT_SECRET: not-used-by-reset-demo-placeholder-32+`. 스크립트는 JWT를 쓰지 않지만 `loadConfig`가 32자 이상을 요구하므로 비밀이 아닌 고정값을 넣고, 주석에 이유를 적는다.
  - job `keep-alive`
    - `if: github.event.schedule == '*/10 23,0-12 * * *'`
    - `curl -fsS --max-time 90 https://visit-booking-api-dwxh.onrender.com/health`
- [ ] **Step 2: 비밀값 등록** (값을 출력하지 않는다)
  ```bash
  node -e 'process.loadEnvFile(".env.neon"); process.stdout.write(process.env.DATABASE_URL)' | gh secret set DATABASE_URL -R xoxoworld/visit-booking-api
  ```
  확인: `gh secret list -R xoxoworld/visit-booking-api`에 `DATABASE_URL`이 있음
- [ ] **Step 3: README 갱신 후 커밋 · push · PR**
- [ ] **Step 4: 머지 후 수동 실행으로 확인**
  - `gh workflow run demo.yml` → `gh run watch` 성공
  - 로그에 `deletedBookings` 등의 결과가 찍힘
  - `GET /slots` 첫 항목이 KST 오늘 이후

---

## Part 2 — jayeon-platform (브랜치 `feat/visit-booking`, 설계 문서 커밋 위에서)

### Task 3: `lib/visit` — 타입 · API 클라이언트 · 순수 함수

**Files:**
- Create: `lib/visit/types.ts`, `lib/visit/slots.ts`, `lib/visit/api.ts`, `lib/visit/errors.ts`, `lib/visit/idempotency.ts`
- Test: `tests/unit/visitSlots.test.ts`, `tests/unit/visitApi.test.ts`, `tests/unit/visitErrors.test.ts`

**Interfaces:**
- Produces:
  - `type Slot = { id: number; startsAt: string; endsAt: string; available: boolean }`
  - `type DayGroup = { date: string /* "2026-12-10" KST */; label: string /* "12/10 (목)" */; slots: (Slot & { time: string /* "13:00" */ })[]; hasAvailable: boolean }`
  - `groupSlotsByKstDate(slots: Slot[]): DayGroup[]` — 날짜 오름차순
  - `formatConfirmedAt(startsAt: string): string` → `"12월 10일(목) 13:00"`
  - `type BookingInput = { slotId: number; customerName: string; phone: string; address: string; memo?: string }`
  - `type Booking = { id: number; slotId: number; status: "confirmed" | "cancelled" }` (+ API의 나머지 필드)
  - `class VisitApiError extends Error { status: number; code: string; details?: Record<string, string[]>; retryAfter?: number }`
    - 네트워크 오류는 `status: 0, code: "NETWORK"`
    - 시간 초과는 `status: 0, code: "TIMEOUT"`
  - `fetchSlots(baseUrl: string, opts?: { signal?: AbortSignal; timeoutMs?: number /* default 75_000 */ }): Promise<Slot[]>`
  - `createBooking(baseUrl: string, input: BookingInput, idempotencyKey: string): Promise<Booking>`
    - `POST /bookings`, `Content-Type: application/json`, `Idempotency-Key`
    - 201은 Booking, 그 외는 `VisitApiError`. `Retry-After` 헤더는 숫자로 바꾼다.
  - `describeError(e: unknown): { message: string; refreshSlots: boolean; fieldErrors: Partial<Record<keyof BookingInput, string>> }`
  - `nextIdempotencyKey(prev: { payload: string; key: string } | null, payload: string, uuid?: () => string): { payload: string; key: string }`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `visitSlots.test.ts`
    - 자정 경계: `2026-12-09T15:30:00Z`는 `date: "2026-12-10"`, `label: "12/10 (목)"`, `time: "00:30"`
    - 같은 KST 날짜끼리 묶이고 날짜 순으로 정렬됨
    - 모두 `available: false`인 날은 `hasAvailable: false`
    - `formatConfirmedAt("2026-12-10T04:00:00.000Z")` === `"12월 10일(목) 13:00"`
  - `visitApi.test.ts` (`vi.stubGlobal("fetch", …)`)
    - `fetchSlots`는 `${base}/slots`를 호출하고 `slots` 배열을 돌려줌
    - `createBooking`은 `Idempotency-Key` 헤더와 JSON 본문을 보냄
    - 409 `{error:{code:"SLOT_TAKEN",message:"…"}}`이면 `VisitApiError{status:409, code:"SLOT_TAKEN"}`
    - 429 + `Retry-After: 42`이면 `retryAfter: 42`
    - fetch reject이면 `code: "NETWORK"`
    - `timeoutMs: 10`에 끝나지 않는 fetch이면 `code: "TIMEOUT"`
  - `visitErrors.test.ts`
    - `SLOT_TAKEN` · `SLOT_NOT_FOUND` · `SLOT_IN_PAST` → `refreshSlots: true`, 메시지에 "다른 시간을 선택"이 들어감
    - `VALIDATION_FAILED` + `details: { phone: ["전화번호 형식이 올바르지 않습니다."] }` → `fieldErrors.phone`
    - `TOO_MANY_REQUESTS` + `retryAfter: 42` → 메시지에 "42초"
    - `NETWORK` → 네트워크 안내, `refreshSlots: false`
    - `nextIdempotencyKey`
      - `null`이면 새 키
      - 같은 payload면 같은 키
      - 다른 payload면 새 키 (`uuid` 주입으로 확인)
- [ ] **Step 2: 실패 확인**: `npx vitest run --project unit tests/unit/visit*.test.ts` → 모듈 없음으로 FAIL
- [ ] **Step 3: 구현**
  - KST 변환은 `Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", … }).formatToParts`를 쓴다.
  - 시간 초과는 `AbortSignal.any([opts.signal, AbortSignal.timeout(timeoutMs)])`로 처리한다.
  - `details`의 키는 API 필드명(`customerName` 등)과 같다.
- [ ] **Step 4: 통과 확인**: 같은 명령 → PASS. `npm run typecheck` 통과
- [ ] **Step 5: 커밋** `feat(visit): Add booking API client and KST slot helpers`

### Task 4: `VisitBooking` 컴포넌트

**Files:**
- Create: `components/contact/VisitBooking.tsx` (`"use client"`)
- Modify: `app/globals.css` 또는 기존 contact 스타일 파일. `.contact__form` 계열을 재사용하고, 날짜 · 시간 버튼 스타일만 추가한다.
- Test: `tests/unit/VisitBooking.test.tsx`

**Interfaces:**
- Consumes: Task 3 전체, `formatPhone` (`lib/contact/formatPhone.ts`), `SITE.phone`, `telHref`
- Produces: `export function VisitBooking({ apiUrl }: { apiUrl?: string })`

- [ ] **Step 1: 실패하는 테스트 작성** (`ContactForm.test.tsx`의 렌더링 · `fetch` 모킹 방식을 따른다)
  - `apiUrl` 없음 → "온라인 방문 예약을 준비 중입니다", 전화 링크가 있음, fetch 호출 0회
  - 응답이 3초 넘게 없음 (fake timers) → "예약 서버를 준비하고 있어요 (최대 1분)"
  - 75초 시간 초과 → "다시 시도" 버튼. 누르면 fetch가 다시 호출되고, 성공하면 날짜 버튼이 보임
  - 빈 목록, 또는 모두 마감 → "현재 예약 가능한 시간이 없습니다" + 전화 링크
  - 정상 흐름: 날짜 → 시간 → 필드 입력 → 동의 → 제출 → "12월 10일(목) 13:00 방문 예약이 확정되었습니다." + "예약번호 #7"
  - 제출 버튼을 빠르게 두 번 클릭 → `POST /bookings` 1회
  - 첫 제출이 NETWORK 실패 → 그대로 다시 제출 → 두 요청의 `Idempotency-Key`가 같음
  - `SLOT_TAKEN` 응답 → 안내 메시지, `GET /slots` 재호출, 시간 선택이 해제됨
  - 데모 안내 문구가 항상 보임
  - 클라이언트 검증: 연락처 `123` → 제출이 막히고 필드 에러가 보임. 동의하지 않음 → 제출이 막힘
- [ ] **Step 2: 실패 확인**: `npx vitest run --project unit tests/unit/VisitBooking.test.tsx` → FAIL
- [ ] **Step 3: 구현**
  - 상태 `phase: "idle" | "loading" | "waking" | "ready" | "failed" | "submitting" | "done"`
  - 마운트되면 `fetchSlots`를 부르고, 3초 타이머로 `waking`으로 바꾼다.
  - 중복 제출은 `useRef`로 막는다. 이전 키는 `useRef<{payload,key}|null>`에 둔다. payload는 `JSON.stringify(input)`이다.
  - 라벨: 성함 · 연락처 · 현장 주소 · 요청 사항(선택) · 개인정보 수집 · 이용 동의
- [ ] **Step 4: 통과 확인**: 같은 명령 → PASS. `npm run test:unit` 전체 PASS. `npm run lint`에 이 파일의 경고 없음
- [ ] **Step 5: 커밋** `feat(visit): Add VisitBooking component with cold-start and retry handling`

### Task 5: 페이지 · 메뉴 연결 + E2E + 문서

**Files:**
- Create: `app/(site)/contact/visit/page.tsx`, `tests/e2e/visit.spec.ts`
- Modify:
  - `components/contact/SupportVisual.tsx`: `active: "contact" | "visit" | "faq"`, 탭 순서 견적문의 · 방문 예약 · 자주 묻는 질문
  - `components/layout/nav.ts`: 고객지원 children에 `{ label: "방문 예약", href: "/contact/visit" }` (견적문의 다음)
  - `app/(site)/guide/page.tsx`: "02 현장 방문" 항목에 `/contact/visit` 링크 ("방문 예약하기")
  - `.github/workflows/ci.yml`: `e2e` job env에 `NEXT_PUBLIC_VISIT_API_URL: http://visit-api.test`
  - `.env.example`, `README.md`: 방문 예약 섹션, 아키텍처에 API 추가, 로컬 개발 방법(API는 `PORT=4000`, `CORS_ORIGINS=http://localhost:3000`)

**Interfaces:**
- Consumes: `VisitBooking({ apiUrl })` (Task 4)

- [ ] **Step 1: E2E 작성** (`tests/e2e/visit.spec.ts`)
  - `page.route("http://visit-api.test/**", …)`로 `/slots`와 `/bookings`를 흉내 낸다.
  - `NEXT_PUBLIC_VISIT_API_URL`이 없으면 `test.skip`
  - 테스트 항목
    - 메뉴의 "방문 예약"을 클릭하면 `/contact/visit`로 감
    - 정상 예약 → 완료 문구
    - `SLOT_TAKEN` → 목록 다시 불러옴 (`/slots` 요청 2회)
    - `/slots` 응답을 4초 늦춤 → 준비 중 안내가 보인 뒤 날짜 버튼이 보임
    - `/slots` 500 응답 → 다시 시도
  - 페이지 HTML에 대해 `findForbidden` 검사
- [ ] **Step 2: 페이지 · 메뉴 · 링크 구현**
  - `page.tsx`: `metadata.title = "방문 예약"`, `<SupportVisual active="visit" />`, 왼쪽 안내는 견적문의 페이지 구조를 재사용한다.
  - `<VisitBooking apiUrl={process.env.NEXT_PUBLIC_VISIT_API_URL} />`
- [ ] **Step 3: 확인**
  - `NEXT_PUBLIC_VISIT_API_URL=http://visit-api.test npm run build && npx playwright test tests/e2e/visit.spec.ts` → PASS
  - 기존 E2E 전체: `npm run test:e2e` PASS (로컬 Supabase 실행 중이어야 함)
  - `npm run lint`, `npm run typecheck`
- [ ] **Step 4: 커밋 · push · PR** `feat: Add visit booking page backed by visit-booking-api`

### Task 6: 운영 연결 · 실서비스 확인

- [ ] **Step 1:** Vercel 프로젝트 `jayeon-platform`의 Production 환경변수에 `NEXT_PUBLIC_VISIT_API_URL=https://visit-booking-api-dwxh.onrender.com`을 추가한다. Vercel MCP `create_project_env`를 쓰고, 안 되면 사용자에게 대시보드 단계를 안내한다.
- [ ] **Step 2:** PR 머지 → Production 배포 → `https://jayeon-platform.vercel.app/contact/visit`에서 실제 예약 1건
  - 브라우저 자동화 또는 Playwright로 확인한다.
  - 이름은 `__test__live`를 쓴다. 다음 날 새벽 초기화로 지워진다.
- [ ] **Step 3:** 관리자 토큰으로 `GET /admin/bookings`를 조회해 방금 예약을 확인하고 `POST /admin/bookings/:id/cancel`로 취소한다.
- [ ] **Step 4:** xoxoworld 프로필 README와 메모리 로드맵을 갱신한다 (2단계 완료).
