# 2단계: 문의 접수 API + 관리자 문의 관리 — 설계 문서

작성일: 2026-12-07 · 상태: 승인 대기 · 상위 문서: [jayeon-platform 설계](./2026-12-07-jayeon-platform-design.md)

## 1. 왜 만드는가

1단계로 공개 사이트는 Supabase에서 **읽기만** 한다. 포트폴리오의 핵심 주장인 "풀스택으로 일할 수 있다"는 쓰기 · 로그인 · 권한이 붙어야 근거가 생긴다. 2단계는 원본 사이트의 첫 번째 운영 문제(견적문의가 메일로만 가서 이력 · 상태 관리가 안 됨)를 해결하면서, 면접에서 자주 묻는 **인증 · 권한(RLS) · 서버 쓰기 · 보안**을 한 번에 보여준다.

**성공 기준**
- 방문자가 `/contact` 폼으로 문의를 보내면 DB에 저장되고, 관리자 화면에서 바로 보인다.
- 면접관이 README의 데모 계정으로 30초 안에 `/admin`에 들어가 **문의 상태를 바꾸고 메모를 남길 수 있다.** 삭제 버튼을 누르면 DB가 막고 안내가 뜬다.
- 데이터는 매일 밤 시드 상태로 돌아간다.
- 면접에서 "공개 API를 어떻게 지켰나(검증 · 횟수 제한 · 허니팟 · 키 격리)"와 "권한을 어디서 강제했나(RLS)"를 코드와 테스트로 설명할 수 있다.

## 2. 목표 / 비목표 / 실패 조건

**목표**
- `POST /api/inquiries` 공개 문의 접수 (Route Handler · Zod · IP별 요청 횟수 제한 · 허니팟 · 표준 에러 응답)
- 관리자 로그인 (Supabase Auth, 이메일 + 비밀번호)
- 관리자 화면: 대시보드, 문의 목록(필터 · 검색 · 페이지네이션), 문의 상세(상태 변경 · 담당자 지정 · 메모 타임라인 · 삭제)
- 역할 3종(owner · staff · demo)과 문의 관련 RLS
- 데모 계정 + 매일 밤 초기화 + 공개 문의 7일 뒤 자동 삭제

**비목표 (이번 단계에서 안 함)**
- 시공실적 · FAQ · 사이트 설정 관리 화면 (3 · 4단계)
- 사용자 · 역할 관리 화면 (상위 설계대로 시드 · SQL로만 관리)
- 메일 · 알림 발송, 회원가입, 비밀번호 찾기
- Storage 파일 정리 (데모 업로드는 3단계에서 생김)

**실패 조건 (동작해도 실패)**
- 데모 계정으로 공개 폼에서 들어온 문의가 보인다.
- 데모 계정으로 문의를 삭제할 수 있다.
- 권한이 화면(버튼 숨김)이나 `proxy.ts`에서만 막혀 있고 DB에서는 열려 있다.
- service role 키가 문의 접수 모듈 밖에서 import된다.
- 공개 API를 거치지 않고 횟수 제한이나 허니팟을 우회해 문의를 저장할 수 있다.
- 누군가 회원가입으로 계정을 만들어 관리자 데이터에 접근할 수 있다.

## 3. 제약

- 상위 설계의 제약을 따른다: Next.js 16(App Router) + Supabase + Vercel, 무료 플랜, 공개 저장소, 비밀 값은 환경변수로만 관리한다.
- **Next.js 16은 학습 데이터와 다르다.** 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 관련 문서를 읽는다(AGENTS.md). 예: 미들웨어는 `proxy.ts`다.
- 스키마 변경은 전부 Supabase CLI 마이그레이션으로 한다.
- 1단계 테스트 · CI 구조(unit / integration / e2e, 로컬 Supabase)를 확장한다. 새로 만들지 않는다.
- 각 단계가 끝나면 배포된 상태를 유지한다. 작업 브랜치는 `stage-2`이고, PR로 main에 합친다.

## 4. 접근 방식 (검토한 대안)

### 4.1 문의 저장 방식

| 안 | 내용 | 대가 | 결정 |
|---|---|---|---|
| **A. Route Handler에서만 service role로 저장** | 공개 폼 → `POST /api/inquiries` → 서버 전용 모듈이 service role 클라이언트로 DB 함수 호출 | service role 키가 Vercel 런타임에 들어간다. 코드 위치로 격리하고 테스트로 강제한다 | **채택** |
| B. anon 키로 SECURITY DEFINER 함수 호출 | 관리자 키가 앱에 없다 | anon 키는 공개 값이라서 누구나 API를 거치지 않고 함수를 직접 부를 수 있다. 그러면 IP 횟수 제한과 허니팟을 우회한다 | 기각 |

사용자가 A를 선택했다. 참고로 service role 키 자체는 DB에서 모든 권한을 가진다. "문의 저장만 한다"는 DB 권한이 아니라 **코드 격리**로 보장한다(§5.3). README에서도 이 차이를 정직하게 적는다.

### 4.2 매일 밤 초기화 (설계자 결정)

| 안 | 결정 |
|---|---|
| **GitHub Actions 예약 작업 → 초기화 스크립트** | **채택.** 기존 시드 스크립트 · CI 구조를 재사용한다. 외부 요청이라서 무료 프로젝트 일시 정지 방지에도 확실히 도움이 된다. service role 키는 GitHub Secret에만 둔다 |
| pg_cron (DB 내부) | 기각. DB 내부 작업으로도 일시 정지가 막히는지 불확실하다 |
| Vercel Cron | 기각. 키가 런타임에 하나 더 노출되고, 공개 엔드포인트 보호가 추가로 필요하다 |

### 4.3 요청 횟수 제한 (설계자 결정)

Postgres `rate_limits` 테이블(IP 해시 · 시간 구간 · 횟수)을 쓴다. Upstash 같은 외부 KV는 새 서비스와 키를 늘리는데, 포트폴리오 트래픽에서는 얻는 게 없다.

## 5. 설계

### 5.1 흐름

```
[방문자] /contact 폼 ──fetch──▶ POST /api/inquiries (Route Handler, Node 런타임)
                                 1. 허니팟 체크 → 걸리면 저장 없이 성공처럼 응답
                                 2. Zod 검증 → 실패 시 422 + 필드별 메시지
                                 3. IP 해시 → submit_inquiry(...) RPC (service role)
                                    └ DB 함수 안에서 횟수 제한 확인 + insert를 한 트랜잭션으로
                                 4. 201 / 429 / 500
[관리자] /admin/login ──Supabase Auth──▶ 세션 쿠키 (@supabase/ssr)
         proxy.ts: 세션 갱신 + 비로그인 /admin/* → /admin/login
         /admin/* 서버 컴포넌트: 세션 클라이언트로 조회 (RLS 적용)
         변경: Server Actions (세션 클라이언트, RLS 적용) → revalidate
[GitHub Actions 매일 03:00 KST] npm run reset → reset_demo_data() RPC + 데모 계정 비밀번호 복구
```

- 관리자 화면의 모든 조회와 변경은 **사용자 세션 클라이언트**로 한다. service role을 쓰지 않으므로 RLS가 최종 방어선이 된다.
- `proxy.ts`의 리다이렉트는 편의 기능일 뿐이다. 각 서버 컴포넌트와 Action도 세션과 역할을 다시 확인한다.

### 5.2 데이터 모델 (마이그레이션 추가)

```
profiles       id uuid pk → auth.users(id) on delete cascade
               name text not null · role text check in ('owner','staff','demo') · created_at
inquiries      id uuid pk · source text check in ('seed','public')
               name (1–30자) · phone (숫자 9–11자리, 하이픈 포함 저장) · category text null
               · area (≤50자) null · detail (10–2000자)
               · status text check in ('new','consulting','contracted','closed') default 'new'
               · assignee_id → profiles null · created_at · updated_at (트리거로 갱신)
inquiry_notes  id · inquiry_id → inquiries on delete cascade · author_id → profiles
               · kind text check in ('note','status') · body (1–1000자)
               · from_status / to_status (kind='status'일 때) · created_at
rate_limits    ip_hash text · window_start timestamptz · count int · pk(ip_hash, window_start)
```

- `category`는 폼의 공사 분야를 코드로 저장한다: `steel | residence | commercial | civil | floor | etc`. 화면 라벨은 기존 `WORK_TYPES`와 맞춘다. `etc` 때문에 `categories`의 FK는 걸지 않고 check 제약만 둔다. (설계자 결정)
- 길이 · 형식 제약은 **Zod와 DB check 제약 양쪽에** 둔다. Zod는 친절한 메시지용이고, DB는 최종 보장이다.
- **상태 이력은 DB가 보장한다.** `inquiries`에 `after update of status` 트리거를 건다. 트리거 함수는 `security definer`, `search_path=''`이고, 상태가 실제로 바뀌면 `inquiry_notes(kind='status', from_status, to_status, author_id=auth.uid())`를 기록한다. 사용자는 `kind='note'`만 직접 insert할 수 있다(정책으로 강제). 그래서 PostgREST를 직접 불러도 이력을 건너뛰거나 가짜 이력을 만들 수 없다. Server Action은 `status`만 업데이트한다. (설계자 결정 — 데모 비밀번호가 공개라서 anon 키 + 데모 세션으로 직접 호출하는 경우를 막기 위함)
- 역할 조회 헬퍼 `public.current_app_role()`: `security definer`, `stable`, `search_path=''`이고, `profiles`에서 `auth.uid()`의 role을 돌려준다. 프로필이 없으면 null을 돌려주고, null이면 모든 정책이 거부한다.

### 5.3 공개 문의 API

- **경로**: `app/api/inquiries/route.ts`, `POST`만 받는다. 요청 본문은 JSON이다.
- **service role 격리**: `lib/supabase/admin.ts`(`import "server-only"`)가 service role 클라이언트를 만든다. 이 모듈은 `submitInquiry()` 하나만 export한다. 유닛 테스트가 저장소의 소스 파일을 훑어서 `lib/supabase/admin`을 import하는 곳이 `app/api/inquiries/route.ts`뿐인지 검사한다(시드 · 초기화 스크립트는 자체 클라이언트를 쓴다). `.env.example`의 설명은 "앱 코드에서 금지"에서 "문의 접수 모듈에서만 사용"으로 바꾼다.
- **`submit_inquiry(p_ip_hash, p_name, p_phone, p_category, p_area, p_detail)`**: `security invoker`이고 실행 권한은 `service_role`에만 준다(anon · authenticated는 revoke). 함수 안에서 같은 IP 해시의 현재 구간 횟수를 upsert로 올리고, 한도를 넘으면 insert하지 않고 예외를 낸다. Route Handler는 이 예외를 429로 바꾼다. `source`는 함수가 `'public'`으로 고정한다.
- **횟수 제한 기본값**: IP당 10분에 3건, 전체 하루 200건. 값은 환경변수로 덮어쓸 수 있다. IP는 `x-forwarded-for`의 첫 값을 쓰고, `RATE_LIMIT_SALT`와 함께 SHA-256으로 해시해서 저장한다(원 IP는 저장하지 않음). (설계자 결정, 빌더 조정 가능)
- **허니팟**: 기존 폼의 숨은 `botcheck`가 체크되어 오면 저장하지 않고 201을 돌려준다. 봇에게 실패 신호를 주지 않기 위해서다.
- **응답 형식**
  - 201 `{ "ok": true }`
  - 400 `{ "error": { "code": "bad_request", "message": "..." } }` (JSON이 아님 등)
  - 422 `{ "error": { "code": "validation_failed", "message": "...", "fields": { "phone": "..." } } }`
  - 429 `{ "error": { "code": "rate_limited", "message": "..." } }` + `Retry-After` 헤더
  - 500 `{ "error": { "code": "internal", "message": "잠시 후 다시 시도해 주세요." } }` (내부 오류 내용은 노출하지 않음)
- **Zod 스키마**는 `lib/inquiries/schema.ts`에 두고 폼과 API가 함께 쓴다. 개인정보 동의(`agree === true`)는 필수다.
- **폼 연결**: `ContactForm`의 `disabled`를 해제하고 `fetch`로 제출한다. 제출 중에는 버튼을 막고, 성공하면 폼을 초기화하고 완료 메시지를 보여준다. 422는 필드 옆에 메시지를, 429와 500은 폼 상단에 메시지를 보여준다. 데모 안내 문구("실제 정보를 입력하지 마세요")는 유지한다. 컴포넌트 주석의 "Server Action submit"은 Route Handler 기준으로 고친다.

### 5.4 인증 · 권한

- **로그인**: `/admin/login`, 이메일과 비밀번호. 로그인 화면에 데모 계정 정보를 표시한다(README와 같은 값). 로그아웃 버튼은 관리자 헤더에 둔다.
- **회원가입 차단**: `supabase/config` 로컬 설정과 원격 프로젝트 양쪽에서 이메일 가입을 끈다. 그래도 계정이 생기는 경우를 대비해, 프로필이 없는 사용자는 `current_app_role()`이 null이 되어 모든 접근이 거부된다. 관리자 레이아웃은 프로필이 없으면 로그아웃시키고 안내를 보여준다.
- **계정 생성**: 시드 스크립트가 Auth Admin API로 owner 1개와 demo 1개를 만들고 `profiles`를 채운다. 값은 환경변수 `OWNER_EMAIL / OWNER_PASSWORD / DEMO_EMAIL / DEMO_PASSWORD`에서 읽는다. demo 값은 README에 공개하고 owner 값은 공개하지 않는다. staff는 테스트에서만 만든다.

**RLS (이번 단계 대상 테이블)**

| 테이블 · 동작 | anon | demo | staff | owner |
|---|---|---|---|---|
| inquiries 읽기 | 불가 | `source='seed'`만 | 전체 | 전체 |
| inquiries 수정 (`status`, `assignee_id` 컬럼만) | 불가 | `source='seed'`만 | 전체 | 전체 |
| inquiries insert | 불가 (API의 service role만) | 불가 | 불가 | 불가 |
| inquiries 삭제 | 불가 | **불가** | 불가 | 가능 |
| inquiry_notes 읽기 | 불가 | 볼 수 있는 문의의 메모만 | 전체 | 전체 |
| inquiry_notes insert | 불가 | 볼 수 있는 문의에, `kind='note'` · `author_id = 본인`만, **데모 메모 한도 안에서** | 볼 수 있는 문의에, `kind='note'` · `author_id = 본인`만 | 같음 |
| inquiry_notes 수정 · 삭제 | 불가 | 불가 | 불가 | 삭제만 가능 |
| profiles 읽기 | 불가 | 전체의 id · name · role | 같음 | 같음 |
| profiles 수정 | 불가 | 불가 | 불가 | 가능 (역할 변경) |
| rate_limits | 불가 | 불가 | 불가 | 불가 (service role만) |

- 컬럼 단위 수정 제한은 `grant update (status, assignee_id) on inquiries to authenticated`로 하고, 행 단위 제한은 정책으로 한다.
- **상위 설계에서 바뀐 점 (설계자 결정)**: 상위 문서는 profiles를 "본인만 읽기"로 정했다. 그런데 담당자 지정 드롭다운과 메모 작성자 이름을 보여주려면 다른 관리자의 이름이 필요하다. 그래서 로그인한 관리자 역할은 모든 프로필의 id · name · role을 읽을 수 있게 바꾼다. 데모 데이터의 이름은 전부 가짜다.
- **데모 메모 한도 (설계자 결정)**: 데모 계정은 모두가 함께 쓰는 공개 계정이라서 메모 도배로 화면을 망칠 수 있다(상위 설계의 실패 조건). 그래서 demo 역할의 메모는 본문 300자 이하로 제한하고, 초기화 이후 데모 계정이 쓴 메모가 총 100건을 넘으면 insert를 거부한다. 거부 판정은 `security definer` 헬퍼 함수로 insert 정책 안에서 한다. 화면에는 "데모 메모 한도에 도달했습니다. 매일 03:00에 초기화됩니다."를 보여준다. 내용 검열은 하지 않는다. README에 이 한계를 적는다.
- **데모 계정 잠금 대비 (설계자 결정)**: 데모 세션은 Supabase Auth를 직접 불러 자기 비밀번호나 이메일을 바꿀 수 있고, 이걸 막을 Auth 훅은 없다. 대신 **30분마다 데모 계정 정보만 복구하는** 가벼운 예약 작업을 둔다(데이터는 건드리지 않음). 그래서 잠겨도 최대 30분이다. 로그아웃은 `scope: 'local'`로 한다. 기본값(global)을 쓰면 한 방문자가 로그아웃할 때 다른 방문자들의 데모 세션까지 끊긴다.
- **데모 삭제 시도**: 삭제 버튼은 모든 역할에 보인다. 데모 계정이 누르면 RLS 때문에 삭제되는 행이 0건이 되고, Action은 "데모 계정은 삭제할 수 없습니다 (DB 권한으로 차단됨)"를 보여준다. 0건 삭제를 성공으로 오인하지 않도록 삭제된 행 수를 확인한다.

### 5.5 관리자 화면

공개 사이트의 SCSS 디자인 언어(색 · 타이포)를 따르되, 관리자는 단순한 표 · 폼 위주로 만든다. 별도 UI 라이브러리는 쓰지 않는다.

```
/admin               대시보드
  [접수 4] [상담 중 3] [계약 2] [종료 3]      ← 상태별 카드, 누르면 목록 필터
  최근 7일 접수: 일별 막대 (단순 CSS 막대로 충분)
  최근 문의 5건: 날짜 · 성함 · 분야 · 상태
/admin/inquiries     목록
  [상태 ▾] [분야 ▾] [검색: 성함 · 내용]
  표: 접수일 · 성함 · 연락처 · 분야 · 지역 · 상태 · 담당자   (20건씩, 쿼리스트링 페이지네이션)
/admin/inquiries/[id] 상세
  문의 내용 전체 | 상태 [▾ 변경] · 담당자 [▾ 지정] · [삭제]
  메모 타임라인 (메모 + 상태 변경 이력, 최신순) · [메모 입력]
```

- 필터 · 검색 · 페이지는 URL 쿼리스트링에 둔다. 새로고침하거나 링크를 공유해도 상태가 유지된다.
- 관리자 페이지는 요청마다 렌더링하고 캐시하지 않는다. 변경 후에는 해당 경로를 revalidate한다. 공개 페이지 캐시와는 관련이 없다.
- 상단에 "데모 계정 · 매일 03:00에 초기화됩니다" 배너를 둔다(role=demo일 때만).

### 5.6 시드 · 초기화

- **시드 문의**: `supabase/seed/inquiries.json`에 가짜 문의 약 12건을 둔다. 상태 4종과 분야를 고루 섞고, 메모 · 상태 이력을 포함한다. 날짜는 **실행 시점 기준 상대값**(예: `days_ago: 2`)으로 저장한다. 그래야 초기화할 때마다 대시보드의 "최근 7일"이 살아 있다. 가짜 연락처는 `010-0000-xxxx` 형식만 쓴다.
- **`reset_demo_data(p_inquiries jsonb)`** (security invoker, service_role만 실행) — 한 트랜잭션:
  1. `source='seed'` 문의 삭제(메모는 cascade) 후 다시 insert
  2. `source='public'`이고 7일 지난 문의 삭제
  3. 1일 지난 `rate_limits` 행 삭제
- **`npm run reset`** (`scripts/reset.ts`): 위 RPC를 호출하고 데모 계정 정보를 복구한다. `npm run seed`도 내부에서 같은 문의 시드를 쓴다.
- **`npm run reset -- --credentials-only`**: 데모 계정 정보만 복구한다. 데모 사용자는 이메일로 찾지 않고 `profiles.role='demo'`로 찾는다. 이메일이 바뀌어도 찾을 수 있게 하기 위해서다. Auth Admin API로 이메일과 비밀번호를 env 값으로 되돌린다.
- **`.github/workflows/reset.yml`**: 예약 두 개 + `workflow_dispatch`(수동 즉시 복구)로 돈다.
  - `cron "0 18 * * *"`(03:00 KST): 전체 초기화
  - `cron "*/30 * * * *"`: 계정 정보만 복구
  - 원격 프로젝트 URL과 service role 키, 계정 값은 저장소 Secret에서 받는다. 실패하면 GitHub 기본 알림 메일이 온다.

### 5.7 테스트

- **unit**: Zod 스키마(경계값, 필수값, 전화번호 형식), IP 해시 · `x-forwarded-for` 파싱, 에러 응답 매핑, service role import 위치 검사, 폼 제출 상태(성공 · 422 · 429 표시)
- **integration (로컬 Supabase)**:
  - anon: inquiries select · insert · delete 거부, `submit_inquiry` · `reset_demo_data` 실행 거부
  - demo: seed 문의만 보임, public 문의는 안 보임, 상태 · 담당자 변경 가능, 다른 컬럼(`detail` 등) 변경 거부, 삭제 시 0건
  - 상태 이력: `status`를 직접 update해도 이력 행이 생김, `kind='status'` 직접 insert 거부, 남의 `author_id`로 insert 거부
  - 데모 메모: 300자 초과 거부, 한도 초과 시 거부, staff · owner는 한도 없음
  - staff: 전체 보임, 삭제 0건 / owner: 삭제 가능, 역할 변경 가능
  - 프로필 없는 인증 사용자: 전부 거부
  - `submit_inquiry`: 한도 초과 시 예외, 다른 IP는 영향 없음
  - `reset_demo_data`: 시드 복구, 7일 지난 public만 삭제, 최근 public은 유지
  - `POST /api/inquiries` 핸들러를 직접 호출: 201 · 422 · 429 · 허니팟
- **e2e**: ① `/contact`에서 문의 제출 → 완료 메시지 ② 데모 계정 로그인 → 문의 상태 변경 → 타임라인에 이력 표시 ③ 데모 계정 삭제 시도 → 차단 메시지 ④ 비로그인 `/admin` 접근 → 로그인 페이지
- CI의 integration · e2e 작업은 `npm run seed`가 계정까지 만들도록 확장하고, 필요한 env를 `scripts/ci-supabase-env.mjs`에서 설정한다.

### 5.8 환경변수 (추가 · 변경)

| 변수 | 위치 | 설명 |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel(서버) · GitHub Secret · 로컬 | **변경**: 문의 접수 모듈 · 시드 · 초기화에서 사용 |
| `RATE_LIMIT_SALT` | Vercel · 로컬 | IP 해시 솔트 |
| `OWNER_EMAIL` / `OWNER_PASSWORD` | 로컬 · GitHub Secret | 시드 전용, 공개 금지 |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | 로컬 · GitHub Secret · README | 공개 데모 계정 |
| `NEXT_PUBLIC_DEMO_EMAIL` / `NEXT_PUBLIC_DEMO_PASSWORD` | Vercel | 로그인 화면 안내용 (공개 값) |

### 5.9 README 갱신

- 로드맵의 2단계 체크, 권한 표(§5.4), 데모 계정, 공개 API 명세(요청 · 응답 예시), "service role을 어디서 왜 쓰는가"
- 트러블슈팅은 **실제로 겪은 것만** 기록한다(상위 설계 원칙). 이후 기술 블로그 글의 소재가 된다.

## 6. 사용자가 정한 것

- 로드맵 1순위로 2단계를 진행한다.
- 데모 계정(쓰기 가능 · 삭제 불가)과 매일 밤 초기화를 **이번 단계에 포함**한다.
- 문의 저장은 **안 A**(Route Handler에서만 service role)로 한다.
- (상위 설계에서) 공개 폼 문의는 데모 계정에 보이지 않고 7일 뒤 삭제되며, 폼에 데모 안내 문구를 둔다.

## 7. 설계자가 정한 것 (확인 필요)

- 초기화는 GitHub Actions 예약 작업(03:00 KST), 요청 횟수 제한은 Postgres 테이블로 한다.
- 횟수 제한 기본값: IP당 10분 3건, 전체 하루 200건
- profiles 읽기를 "로그인한 관리자는 전원의 id · name · role"로 넓힌다(상위 설계 변경).
- 문의 분야는 코드(`steel…etc`)로 저장하고 check 제약을 둔다.
- 상태 이력은 트리거가 기록하고, 사용자는 일반 메모만 직접 쓸 수 있다.
- 데모 메모 한도: 300자, 초기화 사이 총 100건
- 데모 계정 정보는 30분마다 복구하고, 로그아웃은 local 범위로 한다.
- 허니팟에 걸린 요청에도 201을 응답한다.

## 8. 빌더에게 맡기는 것

- 컴포넌트 · 파일 구조, 관리자 화면의 세부 스타일
- `@supabase/ssr` 연결 세부(쿠키 처리, `proxy.ts` matcher) — Next 16 문서와 Supabase 최신 문서를 확인한 뒤 결정
- 대시보드 막대의 구현 방식
- 시드 문의의 구체 내용
- 횟수 제한 값 미세 조정, 전체 하루 한도의 저장 방식, `x-forwarded-for`가 없을 때 처리, 테스트에서 횟수 제한을 피하는 방법
- 시드 메모의 작성자 (owner 또는 demo — staff는 테스트에만 있음)
