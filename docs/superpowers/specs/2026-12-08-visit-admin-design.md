# 방문 예약 관리 화면 설계 (jayeon 관리자 × visit-booking-api)

2026-12-08 · 상태: 승인 대기

## 의도

jayeon 직원이 **jayeon 관리자 화면 안에서** 방문 예약을 관리한다. 예약 목록, 예약 취소, 예약 가능 시간 관리를 포함한다. 지금은 예약 관리를 하려면 visit-booking-api의 관리자 엔드포인트를 직접 호출해야 하고, 로그인도 jayeon과 따로 한다.

포트폴리오 관점의 목적은 **서비스 간 인증**이다. 따로 배포한 API가 자체 관리자 계정 없이 **jayeon의 Supabase 로그인을 직접 확인하고 믿는다.** 풀스택 지원자로서 "두 서비스를 한 사용자 체계로 묶었다"를 끝까지 보여 준다.

## 목표 / 비목표 / 실패 조건

- **목표**
  - `/admin/visits`: 방문 예약 목록 (상태 필터, 더 보기), 예약 취소
  - `/admin/visits/slots`: 예약 가능 시간 보기 · 추가 · 삭제
  - API가 Supabase 로그인 토큰(ES256)을 공개키(JWKS)로 확인하고, 토큰 안의 역할로 권한을 나눈다.
  - 공개 데모 계정으로도 기능을 직접 눌러 볼 수 있다. 단, 실제 방문자 정보는 보이지 않는다.
- **비목표**
  - 새 예약 알림 (직원 메일 · 문자). 다음 단계 후보로 남긴다.
  - 고객 본인 예약 조회 · 취소
  - 견적문의(Supabase)와 방문 예약 데이터 연결
  - API 자체 관리자 로그인 제거 (API 단독 시연용으로 남긴다)
- **실패 조건 (동작해도 실패로 본다)**
  - 데모 계정으로 실제 방문자의 이름 · 전화번호 · 주소가 한 건이라도 보임
  - 데모 계정이 실제 예약을 취소하거나, 공개 예약 페이지의 시간을 지울 수 있음
  - API가 토큰을 확인하지 않고 jayeon 말만 믿음 (헤더 하나 위조로 권한 획득)
  - API가 잠들어 있을 때 관리자 화면이 빈 화면이나 서버 오류로 끝남

## 제약

- **jayeon의 역할**은 Supabase `public.profiles.role` (`owner` · `staff` · `demo`)에만 있다. 로그인 토큰에는 없다.
- **Supabase 토큰 서명**: 배포된 프로젝트는 ES256 비대칭 키를 쓴다 (`/auth/v1/.well-known/jwks.json`에 공개키 1개 확인). 발급자(`iss`)는 `<SUPABASE_URL>/auth/v1`, 대상(`aud`)은 `authenticated`, 만료 1시간.
- **API 데이터**: `bookings`와 `slots`에는 출처 구분이 없다. 매일 04:00 KST 초기화(`resetDemo`)는 예약을 전부 지우고 지난 시간을 지운 뒤 14일치를 채운다.
- **API 관리자 인증**: 지금은 자체 `admins` 테이블 + HS256 토큰(`JWT_SECRET`)만 받는다.
- **Render 무료 플랜**: 잠들면 깨어나는 데 약 1분. 낮 시간에는 10분마다 깨워 둔다.
- **관리자 화면**은 서버 컴포넌트 + Server Action 구조다 (`lib/auth/admin.ts`의 `requireAdmin`).

## 검토한 방식과 선택

**1. 서비스 간 인증** — 선택: ① (2026-12-08 사용자 선택)

| 방식 | 장단점 |
| --- | --- |
| **① 로그인 토큰 전달: jayeon 서버가 직원의 Supabase 토큰을 그대로 API에 보내고, API가 JWKS로 직접 확인** | API가 매 요청 사용자를 스스로 확인한다. 공유 비밀값이 없다. Supabase 설정(역할을 토큰에 넣는 훅)이 필요하다 |
| ② 서비스 비밀키: jayeon 서버가 비밀키로 호출하고 역할을 헤더로 알림 | 가장 간단하다. 하지만 API가 사용자를 확인하지 않아 비밀키가 새면 모든 권한이 뚫린다 |
| ③ 브라우저가 토큰으로 API 직접 호출 | ①과 같은 확인 방식. 관리자 경로에 CORS를 열어야 하고, 서버에서 그리는 기존 관리자 구조와 어긋난다 |

**2. 데모 계정의 범위** — 선택: ① (2026-12-08 사용자 선택)

| 방식 | 장단점 |
| --- | --- |
| **① 견적문의와 같은 방식: 데모는 시드 예약만 보고, 그 안에서 취소 · 시간 관리** | 실제 정보 노출이 없다. 기존 패턴과 같아 설명이 쉽다 |
| ② 실제 예약을 가려서 조회만 | 실제 흐름은 보이지만 눌러 볼 것이 거의 없다 |
| ③ 섞기 | 권한 규칙이 가장 복잡하다 |

**3. 역할을 API에 알리는 방법** — 선택: ① (내 판단)

| 방식 | 장단점 |
| --- | --- |
| **① Supabase Custom Access Token Hook으로 토큰에 `app_role` 클레임 추가** | 토큰 하나로 끝난다. 역할이 바뀌면 다음 토큰 갱신(최대 1시간) 때 반영된다 |
| ② API가 Supabase에 역할을 조회 | API가 Supabase 서비스 키를 가져야 하고, 요청마다 호출이 하나 늘어난다 |

## 설계

### A. jayeon-platform — Supabase

1. **마이그레이션**: `public.custom_access_token_hook(event jsonb)`
   - `profiles`에서 `event->>'user_id'`의 역할을 찾아 `claims.app_role`에 넣는다. 프로필이 없으면 클레임을 넣지 않는다.
   - `supabase_auth_admin`에만 실행 권한과 `profiles` 읽기 권한을 준다. `authenticated` · `anon` · `public`에서는 회수한다. (Supabase 공식 예시 형태를 따른다.)
2. **훅 켜기**
   - 로컬: `supabase/config.jsonc`의 `auth.hook.custom_access_token`.
   - 배포: 대시보드 → Authentication → Hooks에서 켠다. **사용자가 직접 해야 하는 단계**라 계획에 안내 단계로 넣는다.
   - 켜기 전에 발급된 토큰에는 `app_role`이 없다 → API가 403을 준다. 관리자 화면은 "다시 로그인해 주세요"를 보여 준다.
3. **jayeon 쪽 권한 판단은 그대로** `profiles` 조회를 쓴다 (`requireAdmin`). 토큰의 `app_role`은 API용이다.

### B. visit-booking-api

1. **마이그레이션 `002_source.sql`**
   - `bookings.source text not null default 'public' check (source in ('public','seed'))`
   - `slots.source text not null default 'admin' check (source in ('admin','demo'))` — 데모 계정이 만든 시간을 구분한다.
   - `bookings.cancelled_by text` — 누가 취소했는지 (Supabase 사용자 id 또는 `admin:<id>`)
2. **인증 (`src/auth.ts`)** — `requireAdmin`이 두 종류 토큰을 받는다.
   - 헤더의 `alg`가 HS256 → 기존 자체 관리자 토큰. 역할은 `owner`로 본다.
   - ES256 → `createRemoteJWKSet(<SUPABASE_URL>/auth/v1/.well-known/jwks.json)`로 확인. `iss`와 `aud: authenticated`, 만료를 검사한다. `app_role`이 `owner` · `staff` · `demo`가 아니면 403 `FORBIDDEN`.
   - 확인 결과를 `res.locals.actor = { id, role }`에 둔다.
   - 새 환경변수 `SUPABASE_URL`. 없으면 Supabase 토큰은 받지 않는다 (로컬 단독 실행 · 기존 테스트 유지).
3. **권한 규칙** (모든 판단은 SQL 조건으로 한다)

   | 동작 | owner · staff | demo |
   | --- | --- | --- |
   | 예약 목록 `GET /admin/bookings` | 전체 | `source = 'seed'`만 |
   | 예약 취소 `POST /admin/bookings/:id/cancel` | 전체 | 시드 예약만. 아니면 404 (존재 여부도 숨김) |
   | 시간 목록 `GET /admin/slots` (신규) | 전체 + 예약 여부 | 전체 시간 + 예약 여부. 예약자 정보는 없음 |
   | 시간 추가 `POST /admin/slots` | `source='admin'` | `source='demo'`, 데모가 만든 미래 시간 합계 20개까지 (넘으면 429 `DEMO_QUOTA`) |
   | 시간 삭제 `DELETE /admin/slots/:id` (신규) | 예약 기록이 없는 시간 | `source='demo'`이고 예약 기록이 없는 시간만 |

   - 예약 기록이 하나라도 있는 시간(취소된 예약 포함)은 지우지 않는다 → 409 `SLOT_HAS_BOOKING`. 취소 이력을 잃지 않기 위해서다.
   - 데모가 만든 시간은 공개 예약 페이지에도 보인다. 하루 뒤 초기화로 사라지고 개수가 제한되므로 허용한다.
   - 예약 목록 응답에 시간 정보(`startsAt`, `endsAt`)를 붙인다. 관리자 화면이 따로 조회하지 않도록.
4. **매일 초기화 (`resetDemo`)**
   - 기존 동작에 더해 `source='demo'` 시간을 모두 지운다.
   - 시드 예약 5건을 다시 만든다. 고정된 가짜 이름 · `010-0000-00xx` 번호 · 가짜 주소. 앞으로 14일 시간 중 정해진 규칙(예: 3일째, 5일째 …의 10시)으로 고른다. 1건은 `cancelled` 상태.
   - 한 문장(CTE)으로 원자성을 유지한다.
5. **테스트**: 테스트용 ES256 키 쌍과 가짜 JWKS(로컬 HTTP 또는 `createLocalJWKSet` 주입)로
   - 역할별 목록 · 취소 · 시간 추가/삭제 결과 (위 표 전부)
   - 서명 불일치 · 만료 · 다른 `iss` · `app_role` 없음 → 401/403
   - HS256 자체 토큰이 계속 동작
   - 초기화 뒤 시드 예약 5건, 데모 시간 0건
6. **배포 설정**: Render에 `SUPABASE_URL` 추가 (`render.yaml`에 `sync: false`), README 인증 절 갱신.

### C. jayeon-platform — 관리자 화면

1. **API 호출 (`lib/admin/visits.ts`, 서버 전용)**
   - `requireAdmin()` 뒤 `supabase.auth.getSession()`의 `access_token`을 `Authorization: Bearer`로 보낸다. 토큰은 브라우저 코드로 내려가지 않는다.
   - 주소는 서버 환경변수 `VISIT_API_URL`(없으면 `NEXT_PUBLIC_VISIT_API_URL`). 없으면 메뉴는 보이되 "방문 예약 API가 설정되지 않았습니다" 안내.
   - 서버 간 호출이라 CORS 변경은 없다.
2. **메뉴**: 관리자 사이드 메뉴에 `방문 예약` (목록 · 시간 관리)
3. **`/admin/visits` 목록**

   ```
   방문 예약                         [전체] [확정] [취소됨]
   [데모 계정] 시드 예약만 보입니다. 매일 새벽 4시에 초기화됩니다.

   #12  12/10(수) 13:00  홍길동  010-1234-5678  경기 안산시 …   확정   [취소]
   #11  12/09(화) 10:00  김철수  010-…                          취소됨 (12/08 14:02)
                               [더 보기]
   ```
   - 시간은 KST로 표시. 더 보기는 API의 `nextCursor`를 쓴다.
   - 취소는 Server Action + 확인 단계(버튼 두 번 누르기 방식, 브라우저 `confirm` 대화상자는 쓰지 않음). 끝나면 `revalidatePath`.
4. **`/admin/visits/slots` 시간 관리**

   ```
   예약 가능 시간 (앞으로 14일)
   12/09(화)  10:00 비어 있음 [삭제]   13:00 예약됨   15:00 비어 있음 [삭제]
   ...
   시간 추가: [날짜] [시작 시각] [길이: 1시간] [추가]
   ```
   - 데모 계정은 자기가 만든 시간에만 [삭제]가 보인다 (최종 판단은 API).
5. **API가 잠들어 있을 때**
   - 목록 부분을 `<Suspense>`로 감싸고, 대기 중에는 "예약 서버를 깨우는 중입니다 (최대 1분)"를 보여 준다.
   - 호출 시간 제한 75초. 초과 · 네트워크 오류 · 5xx면 "다시 시도" 버튼이 있는 안내를 보여 준다. 페이지 전체가 깨지지 않는다.
6. **에러 처리**: 401/403 → "다시 로그인해 주세요" + 로그아웃 링크. 404 → "없는 예약입니다". 409 · 429 → API 메시지를 그대로 보여 준다.
7. **테스트**
   - 단위: API 응답 → 화면 데이터 변환, 에러 코드 → 메시지
   - E2E (Playwright): 서버에서 API를 부르므로 `page.route`로는 막을 수 없다. 테스트 실행 시 가짜 API 서버(작은 Node 서버)를 띄우고 `VISIT_API_URL`을 그쪽으로 둔다. 목록 · 취소 · 시간 추가 · 대기 안내 · 실패 후 다시 시도를 확인한다.

### D. 문서 · 포트폴리오

- 두 저장소 README: 아키텍처 그림에 "jayeon 관리자 → (Supabase 토큰) → API → JWKS 확인" 흐름 추가.
- 완료 후 프로필 README와 Notion 포트폴리오를 함께 갱신한다.
- 블로그 글감: JWKS로 다른 서비스의 로그인 믿기, Custom Access Token Hook.

## 작업 순서

1. API: 마이그레이션 · 인증 · 권한 · 초기화 · 테스트 → PR → Render에 `SUPABASE_URL` 설정 후 배포
2. jayeon: 훅 마이그레이션 → (사용자) 대시보드에서 훅 켜기
3. jayeon: 관리자 화면 · 테스트 → PR
4. 문서 · 포트폴리오 갱신

## 구현자에게 맡기는 것

- 시드 예약의 구체적인 이름 · 주소 문구와 시간 고르는 규칙
- 컴포넌트 구조와 CSS (기존 견적문의 관리자 스타일을 재사용)
- 가짜 API 서버의 구현 방식
- 대기 · 에러 안내 문구의 세부 표현
