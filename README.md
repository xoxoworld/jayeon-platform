# jayeon-platform

> 직접 퍼블리싱한 건설사 정적 홈페이지를 **Next.js + Supabase 풀스택**으로 다시 만드는 포트폴리오 프로젝트

[![CI](https://github.com/xoxoworld/jayeon-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/xoxoworld/jayeon-platform/actions/workflows/ci.yml)

- **데모**: https://jayeon-platform.vercel.app
- **원본 사이트(정적)**: [xoxoworld/JAYEON-CONSTRUCTION](https://github.com/xoxoworld/JAYEON-CONSTRUCTION) — Vite 멀티 페이지 · SCSS · Vanilla JS · GSAP / Swiper / Lenis
- **현재 단계**: 7단계 — 견적문의를 [sitequote](https://github.com/xoxoworld/sitequote) 견적 관리 데모로 자동 전달(응답 뒤 전달 · 5분마다 재시도 · 관리자 전달 상태). 앞서 6단계: 메인 신뢰 · 전환 섹션과 상담 동선, 예약 API 호출의 요청 ID 로그, '자연 + 건축' 소재 색으로 디자인 정리. 앞서 5단계: 시공실적 상세 · 검색 · 지도, 4단계: 관리자 FAQ · 사이트 설정 관리, 3단계: 시공실적 CMS(사진 업로드 · 썸네일 처리), 2단계: 문의 접수 API + 관리자 문의 관리, 별도 API 서버와 연동한 방문 예약 + 관리자 예약 관리
- **방문 예약**: https://jayeon-platform.vercel.app/contact/visit — 직접 만들어 배포한 [visit-booking-api](https://github.com/xoxoworld/visit-booking-api)(Express · PostgreSQL, Render + Neon)를 브라우저에서 호출
- **관리자 데모**: https://jayeon-platform.vercel.app/admin — 로그인 화면에 데모 계정이 채워져 있습니다 (`demo@jayeon-platform.example` / `demo-jayeon-2026`)

> ⚠️ 실제 회사가 운영에 쓰지 않는 데모입니다. 전화번호 · 이메일 · 주소는 모두 가짜 값이니 실제 정보를 입력하지 마세요.

---

## 데모

| 방문자: 현장 방문 예약 | 직원: 예약 취소 · 시간 추가 · 삭제 (데모 계정) |
| --- | --- |
| ![방문자가 날짜와 시간을 고르고 정보를 입력해 방문 예약을 확정하는 화면](docs/media/demo-visit-booking.png) | ![데모 관리자가 예약을 취소하고, 예약 가능 시간을 추가했다가 삭제하는 화면](docs/media/demo-admin-visits.png) |

실제 배포된 사이트에서 녹화했습니다. 예약 화면은 [visit-booking-api](https://github.com/xoxoworld/visit-booking-api)를 브라우저에서 직접 부르고, 관리자 화면은 직원의 Supabase 토큰을 서버에서 API로 전달합니다.

## 전체 구조

```mermaid
flowchart LR
  Visitor(["방문자"])
  Staff(["직원 · 관리자"])

  subgraph Vercel["Vercel · Next.js 16"]
    Public["공개 페이지<br/>시공실적 · FAQ · 회사 소개"]
    Inquiry["견적문의 API<br/>Zod · 허니팟 · 횟수 제한"]
    Admin["관리자 화면<br/>문의 · 방문 예약 · 시공실적 · FAQ · 사이트 설정"]
  end

  subgraph Supabase["Supabase"]
    Auth["Auth<br/>JWT 발급 (ES256)<br/>+ app_role 훅"]
    PG[("Postgres + RLS<br/>owner · staff · demo")]
  end

  subgraph Render["Render + Neon"]
    API["visit-booking-api<br/>Express 5"]
    Neon[("PostgreSQL<br/>예약 · 예약 가능 시간")]
  end

  Visitor --> Public --> PG
  Visitor -->|"문의 작성"| Inquiry --> PG
  Visitor -->|"방문 예약 (CORS)"| API
  Staff -->|"로그인"| Auth
  Staff --> Admin -->|"사용자 세션"| PG
  Admin -->|"Bearer 토큰 전달"| API
  API -.->|"JWKS로 서명 검증"| Auth
  API --> Neon
```

| 흐름 | 핵심 |
| --- | --- |
| 공개 페이지 | 쿠키 없는 anon 클라이언트 + `"use cache"`, 권한은 RLS |
| 견적문의 | Route Handler → DB 함수 한 트랜잭션에서 횟수 제한과 저장 |
| 관리자 | 직원 세션으로만 조회 · 변경, 역할별 권한은 RLS와 컬럼 권한이 강제 |
| 방문 예약 | 브라우저가 API를 직접 호출, 멱등성 키로 재시도 시 중복 예약 방지 |
| 관리자 예약 관리 | 서버가 Supabase 토큰을 API로 전달, API는 공개키(JWKS)로 검증 — 공유 비밀값 없음 |

모든 저장소는 GitHub Actions에서 단위 · 통합(실제 DB) · E2E 테스트를 돌리고, 공개 데모는 매일 새벽 자동으로 초기화됩니다.

## 왜 만들었나

원본 사이트는 정적 사이트라서 운영할 때 세 가지가 불편했습니다.

| 문제 | 원본 | 이 프로젝트 |
| --- | --- | --- |
| 견적문의가 쌓이지 않음 | Web3Forms로 대표 메일에 바로 전송, 이력 · 상태 관리 불가 | 문의 API → DB 저장, 관리자 화면에서 상태 · 담당자 · 메모 관리 (2단계) |
| 시공실적 추가가 개발자 작업 | 이미지 변환 → JS 데이터 파일 수정 → 재배포 | DB + Storage 기반 목록 (1단계) → 관리자 CMS (3단계, 사진 업로드 · 자동 리사이즈) |
| 숫자 · FAQ 하드코딩 | HTML에 직접 작성 | DB에서 읽고 캐시 (1단계) → 관리자 수정 (4단계, FAQ 추가 · 순서 · 공개 여부, 메인 숫자 4개) |

## 아키텍처 (1단계)

```mermaid
flowchart LR
  subgraph Vercel["Vercel · Next.js 16 App Router"]
    Pages["공개 페이지 8개<br/>Server Components"]
    Cache["'use cache' + cacheLife('max')<br/>cacheTag: works · categories · faqs · site-stats"]
    Client["Client Components<br/>필터 · 뷰어 · 지도 · 아코디언 · 모션"]
  end
  subgraph Supabase
    PG[("Postgres + RLS")]
    ST[("Storage<br/>portfolio 버킷")]
  end
  Pages --> Cache -->|"쿠키 없는 anon 클라이언트<br/>8초 타임아웃"| PG
  Client -->|"next/image"| ST
```

- **공개 데이터는 쿠키 없는 anon 클라이언트로 읽습니다.** `"use cache"` 안에서는 요청별 쿠키를 쓸 수 없고, 공개 데이터라 세션도 필요 없습니다. 권한은 RLS가 지킵니다.
- **조회에 실패하면 빈 목록을 돌려줍니다.** Supabase가 느리거나 멈춰도 페이지는 렌더되고, 데이터가 없는 섹션만 숨겨집니다.
- **캐시 태그를 미리 붙여 두었습니다.** 2~4단계의 관리자 수정(Server Actions)이 `updateTag()`로 해당 데이터만 바로 갱신하게 하려는 준비였고, 3단계의 시공실적 CMS가 `works` 태그에 실제로 씁니다.
- `/portfolio`는 `?cat=` 때문에 요청 데이터가 필요해서 **부분 프리렌더(PPR)** 되고, 나머지 페이지는 정적으로 프리렌더됩니다.

## 2단계: 문의 접수 + 관리자

```mermaid
flowchart LR
  Form["/contact 폼"] -->|"fetch JSON"| API["POST /api/inquiries<br/>Route Handler"]
  API -->|"① 크기 · JSON ② 허니팟 ③ Zod"| API
  API -->|"service role (이 모듈만)"| RPC["submit_inquiry()<br/>IP별 · 하루 횟수 제한 + insert<br/>한 트랜잭션"]
  Admin["/admin<br/>Server Components · Server Actions"] -->|"세션 쿠키 (@supabase/ssr)<br/>anon 키 + 사용자 JWT"| RLS["RLS<br/>owner · staff · demo"]
  Proxy["proxy.ts<br/>세션 갱신 · 비로그인 리다이렉트"] --> Admin
  RPC --> PG[("Postgres")]
  RLS --> PG
  GH["GitHub Actions<br/>03:00 전체 초기화 · 30분마다 데모 계정 복구"] -->|"service role"| PG
```

- **권한은 DB가 강제합니다.** 관리자 화면은 service role을 쓰지 않고, 로그인한 사용자의 세션으로만 조회 · 변경합니다. 화면에서 버튼을 숨기지 않고, 막는 일은 RLS가 합니다. `proxy.ts`의 리다이렉트는 편의 기능이고, 각 페이지와 Action은 `requireAdmin()`으로 세션 · 프로필을 다시 확인합니다.
- **상태 이력은 트리거가 씁니다.** `status`가 바뀌면 DB 트리거가 이력 행을 남깁니다. 사용자는 일반 메모(`kind='note'`)만 직접 쓸 수 있어서, API를 직접 불러도 이력을 건너뛰거나 위조할 수 없습니다.
- **RLS로 막힌 삭제는 에러가 아니라 "0건 삭제"입니다.** 그래서 삭제 Action은 지워진 행 수를 확인하고, 0건이면 "DB 권한으로 차단됨" 안내를 보여줍니다.

## 3단계: 시공실적 CMS

관리자(`/admin/works`)에서 시공실적을 등록 · 수정 · 삭제하고 사진을 올립니다. 분야 탭(`?cat=`), 사진 여러 장 업로드(장마다 올리는 중 · 처리 중 · 완료 · 실패 이유 표시), 순서 ↑ ↓ · 대표로 · 삭제, 두 번 눌러야 지워지는 실적 삭제를 지원합니다. owner · staff의 변경은 `updateTag("works")`로 공개 `/portfolio`에 바로 반영되고, 사진이 없는 실적은 공개 목록에서 숨겨집니다.

```mermaid
flowchart LR
  Browser["브라우저<br/>사진 선택"] -->|"requestUpload (한도 확인)"| SA["Server Action<br/>(세션)"]
  SA -->|"서명 업로드 URL"| Browser
  Browser -->|"원본 업로드"| Up[("uploads 버킷<br/>비공개 · 본인 폴더")]
  Browser -->|"processUpload"| SA
  SA -->|"sharp: EXIF 회전 · 메타 제거<br/>긴 변 1280 + 썸네일 폭 640 (webp)"| Store["lib/supabase/imageStore.ts<br/>(service role)"]
  Store --> B1[("portfolio<br/>공개")]
  Store --> B2[("portfolio-demo<br/>비공개")]
  SA -->|"세션으로 work_images insert (RLS)"| PG[("Postgres")]
  SA -.->|"owner · staff만"| Tag["updateTag(works)"]
```

- **원본은 브라우저가 Storage로 직접 올립니다.** 서버는 서명 업로드 URL만 발급하고, 올라온 원본을 받아 `sharp`로 변환합니다. 파일 본문이 Server Action 요청 크기 제한을 지나가지 않습니다.
- **이미지 처리 규칙**: 큰 이미지는 긴 변 1280px(작으면 키우지 않음), 썸네일은 폭 640px, 둘 다 webp입니다. EXIF 회전을 적용하고 메타데이터는 지우며, 압축 폭탄을 막으려고 `limitInputPixels`를 4천만 픽셀로 제한합니다. 파일은 10 MB 이하의 JPG · PNG · WebP, 실적당 사진은 10장까지입니다. 처리 중 실패하면 만든 파일과 원본을 지웁니다.
- 저장 경로는 `works/<work_id>/<uuid>.webp`와 `..._s.webp`(썸네일)입니다.

| 버킷 | 공개 | 용도 | 쓰기 |
| --- | --- | --- | --- |
| `portfolio` | 공개 | 시드와 owner · staff 실적의 변환 이미지 | service role(`imageStore`)만 |
| `portfolio-demo` | 비공개 | 데모 실적의 변환 이미지(관리자 화면에서만 서명 URL로 표시) | service role(`imageStore`)만 |
| `uploads` | 비공개 | 업로드 원본 임시 보관(처리 후 삭제, 10 MB · 이미지 형식만) | 로그인 사용자, 본인 `<uid>/` 폴더만 |

로그인한 사용자(`authenticated`)는 `portfolio` · `portfolio-demo`에 쓰기 · 수정 · 삭제 정책이 없습니다.

## 4단계: FAQ · 사이트 설정

관리자 `/admin/faqs`에서 FAQ를 추가 · 수정하고 공개 여부와 순서(↑ ↓)를 바꾸며, 두 번 눌러 삭제합니다(새 FAQ는 맨 뒤). `/admin/settings`에서는 메인 숫자 4개의 라벨 · 값 · 접미사를 한 번에 저장하고, 하나라도 실패하면 전부 저장되지 않습니다. owner · staff의 저장은 `updateTag("faqs")` / `updateTag("site-stats")`로 메인과 `/contact/faq`에 바로 반영됩니다.

- **데모는 실제 값의 복사본만 고칩니다.** `faqs` · `site_stats`에 `is_demo` 컬럼을 두어, owner · staff는 실제 행만, demo 계정은 데모 사본만 읽고 고칩니다(RLS). 3단계의 데모 변경은 공개 사이트에 닿지 않는다는 규칙을 지키려고, 실제 데이터를 직접 고치게 하지 않고 사본을 쓰는 방식을 택했습니다. 숫자는 기본키가 `(key, is_demo)`입니다.
- **공개 읽기 정책은 `to anon`으로만 둡니다.** 로그인 사용자에게도 열어 두면 정책이 OR로 합쳐져 데모 계정이 실제 FAQ를 읽게 되기 때문입니다.
- **데모 사본은 다시 만듭니다.** 밤 초기화(03:00 KST)와 시드가 `rebuild_demo_content()`로 실제 값을 복사해 데모 사본을 새로 만듭니다.
- **두 행을 바꾸는 동작은 DB 함수 하나로 처리합니다.** `move_faq`(순서 맞바꾸기)와 `save_site_stats`(숫자 4개 일괄 저장)는 security invoker라서 호출자의 RLS가 그대로 적용되고, 중간에 실패하면 전부 되돌아갑니다.

## 5단계: 시공실적 상세 · 검색 · 지도

공개 `/portfolio`를 "사진 목록"에서 찾아볼 수 있는 실적 페이지로 키웠습니다.

- **상세 페이지** `/portfolio/[id]`: 공사 정보 표(분야 · 지역 · 기간 · 규모 · 건축주 유형), 소개, 사진 갤러리와 크게 보기, 이전/다음 실적, 견적문의 링크. 공개된 실적은 미리 만들고(`generateStaticParams`) 나중에 공개한 실적은 요청 때 만들며, sitemap에도 들어갑니다.
- **검색 · 연도/상태 필터**: 검색어, 연도, 진행중/준공 상태를 분야 탭과 함께 쓰고, 선택은 URL 쿼리에 남아 공유할 수 있습니다.
- **시·군·구 지도** (`/portfolio?view=map`): 주소가 아니라 `regions` 테이블(서울 · 경기 · 인천 66곳)의 시·군·구 중심 좌표에 실적을 모아 보여 줍니다. 번지 단위 위치를 받지 않는 구조라 정확한 위치가 노출될 수 없습니다.
- **대표 실적**: 관리자가 `is_featured`로 고른 실적이 메인에 나옵니다. 관리자 실적 폼에는 지역 · 상태 · 착공/준공일 · 규모 · 건축주 유형 · 소개 · 대표 여부가 추가됐습니다.

> ⚠️ **실적 제목 · 지역 · 기간 · 규모 등은 데모 데이터입니다.** 시드 93건에 그럴듯한 값을 채웠을 뿐 실제 시공 이력이 아닙니다. 발주처 이름과 상세 주소는 받지도 보여 주지도 않습니다.

- **`location` 컬럼은 삭제했습니다.** 이전 자유 입력 주소 컬럼은 배포 순서 때문에 5단계 PR에서는 남겨 두었다가, 운영 DB에 값이 없는 것을 확인한 뒤 후속 마이그레이션(`20261213000004`)으로 지웠습니다.

## 6단계: 메인 신뢰 · 전환

"사이트를 본 고객이 견적문의나 방문 예약으로 이어지게" 하는 것이 목표입니다. 메인을 8개에서 15개 섹션으로 늘리고, 상담으로 가는 길을 여러 곳에 두었습니다.

- **상담 동선**: 메인 비주얼 바로 아래 `견적문의 · 방문예약 · 전화` 카드, 공사 과정 1단계의 바로가기, 마지막 상담 섹션은 "온라인 견적문의 / 현장 방문 예약" 두 갈래. 태블릿 · 모바일에서는 모든 공개 페이지 하단에 `전화 · 견적문의 · 방문예약` 고정 바(지금 보고 있는 페이지는 `aria-current`로 표시, 푸터 · 퀵 메뉴를 가리지 않도록 여백 확보, 관리자 화면에는 없음).
- **실제 데이터로 만든 섹션**: 시공 지역 요약(공개 실적의 시 · 군 · 구 수와 상위 5곳, 지도 보기로 연결), 자주 묻는 질문 미리보기(FAQ 상위 4개, JS 없이 `<details>`로 펼침, FAQ가 없으면 섹션 숨김).
- **신뢰 섹션(데모 데이터)**: 면허 · 인증 띠, 선택하는 이유 4가지, 고객 후기(같은 분야 · 지역의 준공 실적 상세로 연결), 연혁 요약, 협력사 띠. 회사소개에는 연혁 전체(`/company#history`)와 면허 · 인증 목록을 추가했습니다.
- 새 섹션은 모두 서버 컴포넌트이고 새 라이브러리는 없습니다. 상담 바만 현재 경로 표시용 작은 클라이언트 컴포넌트입니다. 협력사 띠는 CSS 애니메이션이며, 멈춤 버튼(키보드 · 터치 사용자도 멈출 수 있게)과 마우스 · 포커스가 올라가면 멈추고, 움직임 줄이기 설정에서는 멈춘 목록으로 바뀝니다.

> ⚠️ **면허 · 인증, 고객 후기, 연혁, 협력사는 모두 가상의 데모 데이터입니다.** [`lib/content/trust.ts`](lib/content/trust.ts) 한 파일에 모았고, 화면의 해당 섹션마다 "데모 데이터" 배지를 붙였습니다. 번호는 `데모-0000-00` 형식, 협력사는 실존하지 않는 이름을 글자로만, 후기는 실명 · 별점 · 날짜 없이 "지역 · 공사 유형 고객"으로만 씁니다(규칙은 단위 테스트로 확인). 연혁 첫 해(2011)는 숫자 섹션의 업력(15년+)과 맞춘 값이라, 업력을 바꾸면 함께 바꿔야 합니다.

## 7단계: sitequote 연동

이 사이트에 남긴 견적문의가 [sitequote](https://github.com/xoxoworld/sitequote)(건설 견적 · 공정 관리 SaaS)의 데모 회사 **견적 요청**으로 자동으로 들어갑니다. 방문자가 문의를 남기면 몇 분 안에 [sitequote 데모](https://sitequote-web.vercel.app)에서 그 문의로 견적서를 만들고 승인 · 발송까지 이어 갈 수 있습니다. 설계: [sitequote의 7단계 설계](https://github.com/xoxoworld/sitequote/blob/main/docs/superpowers/specs/2026-12-18-stage7-jayeon-integration-design.md) · 계획: [`docs/superpowers/plans/2026-12-18-stage7b-sitequote-forwarding.md`](docs/superpowers/plans/2026-12-18-stage7b-sitequote-forwarding.md)

```mermaid
flowchart LR
  V["방문자"] -->|"POST /api/inquiries"| R["문의 접수 라우트"]
  R -->|"201 (지금과 같음)"| V
  R -.->|"응답 뒤 after()"| S["sitequote API<br/>POST /v1/integrations/inquiries"]
  U["UptimeRobot<br/>5분마다"] -->|"GET /api/cron/forward-inquiries?key=…"| C["재시도 라우트"]
  C -.->|"시각이 된 대기 건만"| S
  R --> DB[("inquiries<br/>forward_*")]
  C --> DB
```

- **방문자는 기다리지 않습니다.** 문의를 저장하고 바로 201로 답한 뒤, 응답이 나간 다음(`after()`)에 sitequote로 한 번 보냅니다. sitequote는 무료 서버라 잠들어 있으면 깨는 데 1분쯤 걸려서, 한 번에 75초까지 기다립니다(라우트 `maxDuration = 90`).
- **보내는 값:** 이름 · 전화 · 분야 이름(예: `주거 인테리어`, 없으면 생략) · 지역(없으면 생략) · 공사 내용. `Authorization: Bearer <연동 키>`, `Idempotency-Key: <문의 id>`, `X-Request-Id: jy-…`. sitequote는 같은 `Idempotency-Key`를 한 번만 받아들이고, 데모 회사 문의는 **받을 때 이름 · 전화번호를 일부 가려서** 저장합니다(원본은 sitequote 어디에도 남지 않음).
- **전달 상태**(`forward_status`): `pending` → `sent`, 또는 `failed`. 관리자 문의 목록 · 상세의 "sitequote" 칸에 `전달됨` · `대기 (n회 시도)` · `실패 (오류 코드)`로 보입니다.

| sitequote 응답 | 결과 |
| --- | --- |
| 201 · 200 | `전달됨` |
| 400 · 401 · 403 · 413 · 422 | 다시 보내도 같으므로 바로 `실패` (서버 로그에 경고) |
| 3xx 리다이렉트 | 따라가지 않고 바로 `실패`: `SITEQUOTE_API_URL`이 틀렸다는 뜻(`http://` · 끝에 `/v1` 중복 등) |
| 그 밖의 2xx(204 등) | 아래 줄처럼 다시 보내고, 로그에도 실패로 남김 |
| 429 · 5xx · 시간 초과 · 네트워크 오류 | 5분 → 15분 → 1시간 → 3시간 → 6시간 → 12시간 뒤 다시(429는 `Retry-After`가 더 길면 그만큼), 7번째도 실패하면 `실패` |

- **재시도:** UptimeRobot이 5분마다 `GET /api/cron/forward-inquiries?key=<FORWARD_CRON_SECRET>`을 부릅니다(무료 플랜은 헤더를 못 넣어 비밀값을 주소에 둠). 시각이 된 대기 건을 오래된 순으로 5건까지 차지해 `{ due }`로 바로 답하고, 보내기는 응답 뒤(`after()`)에 합니다. sitequote가 깨어나는 1분 동안 UptimeRobot이 기다리다 jayeon 장애로 오해하지 않게 하려는 것입니다. 결과는 행과 로그에 남습니다. 키가 틀리면 404, 밀린 건이 없으면 sitequote를 부르지 않아 잠든 서버를 깨우지 않습니다. Vercel Cron은 무료 플랜에서 하루 1번이라 쓰지 않았습니다.
- **같은 건을 두 번 보내지 않게:** 보내기 전에 DB 함수 `claim_inquiry_forwards`가 "대기 중이고 시각이 된" 행의 다음 시각을 2분 뒤로 미루며 차지합니다(`for update skip locked`). 응답 뒤 전달과 재시도가 겹쳐도 한쪽만 보내고, 그래도 겹치면 sitequote의 `Idempotency-Key`가 막습니다.
- **보내지 않는 것:** 시드 문의와 이 기능 배포 전에 들어온 문의(`forward_status`가 비어 있음). 환경 값이 없으면(로컬 · 테스트) 아무것도 보내지 않고 대기로 둡니다.
- **동의 문구:** 견적문의 폼의 개인정보 동의에 "문의 내용은 견적 관리 데모(sitequote)로 함께 전달되며, 이름 · 전화번호는 일부를 가려 저장됩니다."를 덧붙였습니다. jayeon은 입력한 그대로 보내고, 가리는 것은 sitequote가 데모 회사로 받을 때입니다. 그래서 연동 키는 꼭 sitequote **데모 회사**의 키여야 합니다.
- **환경 값(서버 전용):** `SITEQUOTE_API_URL`(예: `https://sitequote-api.onrender.com`, `/v1` 없이), `SITEQUOTE_INTEGRATION_KEY`(sitequote 대표가 만든 연동 키), `FORWARD_CRON_SECRET`.
- **전화번호 규칙:** 문의 폼은 0으로 시작하는 9~11자리만 받습니다. sitequote도 같은 규칙이라, 폼을 통과한 문의가 `http_422`로 실패하지 않습니다.
- **재시도 비밀값이 새면:** `FORWARD_CRON_SECRET`은 주소에 있어 Vercel 요청 로그와 UptimeRobot 설정에 남습니다. 새 값을 만들어(`openssl rand -hex 32`) Vercel 환경 값을 바꾸고 다시 배포한 뒤, UptimeRobot 모니터 주소도 같은 값으로 바꿉니다. 이 키로 할 수 있는 일은 이미 시각이 된 대기 건을 보내게 하는 것뿐이고 응답은 `{ due }` 숫자 하나라, 새도 문의 내용이 드러나지는 않습니다.
- **실패한 건을 다시 보내려면:** 원인(주소 · 키)을 고친 뒤 Supabase SQL 편집기에서 대기로 돌리면, 다음 재시도(5분 안)에 보냅니다.

  ```sql
  update public.inquiries
     set forward_status = 'pending', forward_attempts = 0, forward_next_at = now(), forward_error = null
   where forward_status = 'failed';  -- 한 건만: and id = '…'
  ```
- **실제 주소에서 잰 값(12-18):** sitequote가 깨어 있을 때 0.7초 · 1.1초, 20분 쉬게 해 잠든 뒤에는 28.0초 만에 201(응답 뒤에 기다림). 세 번 모두 방문자는 2초 안에 201을 받았습니다.
- **배포 순서:** 새 칸을 읽는 코드라 운영 DB에 마이그레이션을 먼저 적용합니다(`supabase db push --remote`, CLI 3은 `--remote`가 없으면 로컬 DB에 적용). 실제로 순서가 바뀐 동안 관리자 문의 화면이 열리지 않았고, 그 사이 들어온 문의는 배포 전 문의처럼 보내지 않았습니다.

## 디자인: '자연 + 건축' 소재 색

원본에서 옮겨 온 색은 글자가 무채색(`#111` · `#333` · `#737373`)이고 어두운 섹션이 진녹 · 검정 · 회색 세 가지로 섞여 있어, 녹색 면 위에서 글자만 차갑게 뜨고 섹션 흐름이 끊겼습니다(#24). 회사명에 맞춰 섹션 면을 자연과 건축의 소재 색으로 나눴습니다(#25).

| 소재 | 토큰 | 쓰는 곳 |
| --- | --- | --- |
| 소나무 | `$c-primary-dk` `#173a29` | 사업분야 · 상담 섹션 · 오시는 길 정보 패널 |
| 이끼 | `$c-sage` `#e1eadb` | 숫자 통계 · 공사 진행 과정 · 오시는 길 |
| 흙 + 목재 | `$c-soil` `#3a2e24` + `$c-timber` `#d9a46a` | 연혁 |
| 콘크리트 | `$c-bg` `#ebece7` | 바로가기 띠 · 고객 후기 · FAQ |
| 철골 | `$c-steel` `#1d2522` | 선택하는 이유 · 푸터 |

- 흰 면은 시공 사진이 주인공인 섹션(인증 · 회사 소개 · 대표 실적 · 협력사)에만 남겼습니다.
- 글자 · 선 색도 로고 그린 쪽으로 기울인 한 가족(제목 `#16241c`, 본문 `#34413a`, 보조 `#5d6a62`)으로 맞췄습니다.
- 강조색은 면에 따라 정해 둡니다. 라임은 소나무 · 철골 위에서만, 목재는 흙 위에서만 씁니다(둘 다 5.7:1 이상). 밝은 면에서는 대비가 낮아 쓰지 않습니다.
- 보조 글자 대비가 가장 낮은 곳은 이끼 면 위 4.6:1로, 모든 조합이 WCAG AA를 넘습니다. 토큰과 대비 값은 [`styles/abstracts/_variables.scss`](styles/abstracts/_variables.scss) 주석에 함께 적었습니다.

## 성능 · 접근성 (Lighthouse)

디자인은 그대로 두고 공개 페이지의 모바일 성능 · 접근성 · SEO 기본기를 손봤습니다(#15, #16). 2026-12-10에 Lighthouse 12로 같은 조건에서 3회씩 재고 중앙값을 적었습니다. 전: 개선 전 운영 배포, 후: #16 배포(둘 다 Vercel 배포 고유 주소).

**모바일**

| 페이지 | 성능 | LCP | CLS | 접근성 |
| --- | --- | --- | --- | --- |
| / | 74 → **94** | 7.6 → **3.1 s** | 0.002 → 0.002 | 97 → **100** |
| /portfolio | 60 → **95** | 5.3 → **2.9 s** | 0.501 → **0** | 96 → **100** |
| /contact | 79 → **96** | 5.5 → **2.8 s** | 0.001 → 0 | 96 → **100** |
| /contact/faq | 76 → **97** | 5.3 → **2.7 s** | 0.001 → 0 | 96 → **100** |
| /company | 77 → **97** | 6.3 → **2.6 s** | 0.001 → 0 | 96 → **100** |
| /business | 76 → **95** | 6.5 → **2.9 s** | 0.004 → 0 | 96 → **100** |

데스크톱 성능은 89~98 → 99~100입니다. 배포 고유 주소에는 Vercel이 `x-robots-tag: noindex`를 붙여 SEO 항목 하나(크롤링 허용)가 항상 떨어지므로 SEO 점수는 표에서 뺐습니다.

**운영 주소에서는 메인 모바일이 더 낮게 나옵니다.** 머지 후 운영 주소(`jayeon-platform.vercel.app`)에서 같은 방법으로 재면 메인 모바일은 성능 74 · LCP 약 5.0 s입니다(3회 중앙값, 추가 5회도 5.0~5.4 s). 다른 페이지는 성능 94~95 · 접근성 100 · SEO 100으로 표와 같습니다. 같은 빌드인데 차이가 나는 이유는 첫 화면이 그려지는 시점입니다. 배포 고유 주소에서는 첫 화면(약 0.12 s)이 한글 폰트 Pretendard 조각(약 300KB)을 요청하기 전에 그려지고, 운영 주소에서는 요청이 시작된 뒤(약 0.26 s)에 그려집니다. Lighthouse의 느린 모바일 시뮬레이션은 첫 화면 전에 시작된 요청을 LCP 계산에 넣기 때문에 점수가 3초대와 5초대로 갈립니다. 실제 브라우저에서는 두 주소 모두 0.3초 안에 제목이 보입니다. 폰트를 첫 화면 뒤로 미루면 점수는 오르겠지만 글꼴이 바뀌며 깜빡이고 레이아웃이 밀릴 수 있어, 디자인을 유지하는 쪽을 택했습니다.

**무엇을 왜 바꿨나**

- **메인 LCP는 시뮬레이션이 무엇을 세는지부터 확인했습니다.** 실제 브라우저에서는 제목이 0.2초 안에 보였지만, Lighthouse의 느린 모바일 시뮬레이션은 첫 화면 전에 시작된 요청을 모두 LCP 경로에 넣습니다. 요청을 하나씩 막아 보니 외부 폰트 CSS(막으면 6.3 → 3.7 s)와 첫 화면 전에 받던 이미지 약 1.8MB가 원인이었습니다.
- **폰트가 첫 화면을 막지 않게 했습니다.** Montserrat는 `next/font`로 직접 호스팅하고, 한글 Pretendard는 CDN을 유지하되 `media="print"`로 받은 뒤 `all`로 바꿉니다.
- **메인 이미지는 순서를 정했습니다.** CSS 배경을 `next/image`로 바꿔 화면 크기에 맞는 파일을 받고, 첫 슬라이드만 먼저 받습니다. 나머지 슬라이드와 아래 섹션 이미지는 페이지 load 뒤에 붙입니다(`AfterLoad`). 상자 크기는 CSS가 잡고 있어 레이아웃은 밀리지 않습니다.
- **히어로 슬라이드를 잘랐습니다.** 첫 슬라이드는 `scale(1.15)`로 화면보다 커서 Chrome이 LCP 후보에서 빼고, Swiper가 시작되기 전 옆 슬라이드가 약 29px 삐져나와 LCP가 되고 있었습니다. 슬라이드마다 `overflow: hidden`을 줬습니다.
- **서브 페이지 상단 배경**을 CSS 배경에서 `next/image`(`priority`)로 바꿔 HTML에서 바로 발견되게 했습니다.
- **CLS**: 시공실적 목록의 로딩 자리와 메인 실적 썸네일의 크기를 미리 잡았습니다(/portfolio 0.501 → 0).
- **접근성**: 공통 회색 `#777` → `#737373`(4.7:1), 푸터 저작권 문구 투명도 0.35 → 0.5(5.2:1). 이후 색 체계는 [디자인](#디자인-자연--건축-소재-색)에서 다시 정리했습니다. 로고 PNG(143 · 211KB)는 표시 크기 2배 WebP(약 10KB)로 바꿨습니다.
- **SEO 기본**: `robots.txt`(`/admin` · `/api` 차단), 공개 9개 경로 sitemap, 페이지별 설명, 1200×630 OG 이미지.

**6단계 이후 운영 주소 (2026-12-11, 3회 중앙값)**

메인을 8 → 15개 섹션으로 늘린 뒤 운영 주소(`jayeon-platform.vercel.app`)에서 다시 쟀습니다.

| 페이지 | 모바일 성능 | LCP | CLS | 접근성 | 데스크톱 성능 |
| --- | --- | --- | --- | --- | --- |
| / | 93 | 3.2 s | 0.002 | 100 | 100 |
| /portfolio | 95 | 2.9 s | 0 | 100 | 100 |
| /portfolio/[id] | 96 | 2.7 s | 0.011 | 100 | 100 |
| /contact | 95 | 2.9 s | 0.001 | 100 | 100 |
| /contact/faq | 97 | 2.6 s | 0.001 | 100 | 100 |
| /company | 95 | 2.9 s | 0.001 | 100 | 99 |
| /business | 94 | 3.1 s | 0.003 | 100 | 99 |

- 머지 직전 같은 날 운영 메인은 96 · LCP 2.8 s였습니다. 섹션이 늘어난 비용은 성능 3점 · LCP 0.4 s 정도이고, 새 섹션 이미지는 늦게 불러오고 새 섹션은 서버 컴포넌트라 첫 화면 경로에는 거의 영향이 없습니다.
- 이날은 위에 적은 "운영 주소에서 메인 LCP 약 5.0 s" 현상이 재현되지 않았습니다(두 번 모두 3초대). 측정 시점의 네트워크 · 캐시 상태에 따라 달라지는 것으로 보고 기록만 남겨 둡니다.
- 메인 SEO가 92로 떨어진 원인은 FAQ 미리보기의 "전체 보기" 링크 문구(`link-text`)였고, "자주 묻는 질문 전체 보기"로 고쳤습니다.
- 미리보기 고유 주소에서는 /portfolio가 86으로 나왔지만 운영 주소에서는 95로, 주소에 따른 측정 차이였습니다.

**측정 방법**

Lighthouse는 의존성에 넣지 않았습니다. 임시 폴더에 `npm i lighthouse@12`를 설치하고 실행합니다.

```bash
LIGHTHOUSE_DIR=<lighthouse를 설치한 폴더> CHROME_PATH=<chrome.exe> \
  node scripts/lighthouse.mjs https://jayeon-platform.vercel.app --runs 3
```

보호된 Vercel 미리보기는 홈에서 대표 실적을 찾을 수 없으므로 `LH_WORK_ID`도 필요합니다. 공유 링크(`?_vercel_share=...`)를 `LH_SETUP_URL`로 넘기면 측정 전에 한 번 열어 쿠키를 받습니다. 다른 호스트(로그인 페이지)로 넘어가면 스크립트가 실패합니다.

상세 페이지는 대표 실적 1건을 홈에서 찾아(첫 `/portfolio/<id>` 링크) 함께 잽니다. id가 DB마다 달라서이고, `LH_WORK_ID=<id>`로 직접 지정할 수도 있습니다.

## 방문 예약: 별도 API 서버 연동

```mermaid
flowchart LR
  Page["/contact/visit<br/>VisitBooking (Client Component)"] -->|"GET /slots · POST /bookings<br/>CORS · Idempotency-Key"| API["visit-booking-api<br/>Express 5 · Render (싱가포르)"]
  API --> Neon[("Neon Postgres")]
  GH["GitHub Actions (API 저장소)<br/>04:00 데모 초기화"] --> API
  UR["UptimeRobot<br/>5분마다 /health"] --> API
  GH --> Neon
```

- **브라우저가 API를 직접 호출합니다.** jayeon 서버를 거치면 API의 요청 횟수 제한이 Vercel IP 하나로 묶이기 때문입니다. API는 `CORS_ORIGINS`에 이 사이트만 허용합니다.
- **무료 서버의 콜드 스타트를 화면에서 처리합니다.** 15분 동안 요청이 없으면 서버가 잠들어 깨는 데 1분쯤 걸립니다. 3초가 지나면 "예약 서버를 준비하고 있어요", 75초가 지나면 "다시 시도"를 보여주고, 평소에는 UptimeRobot이 5분마다 불러 서버를 깨워 둡니다.
- **재시도해도 예약이 두 번 생기지 않습니다.** 같은 내용으로 다시 보내면 같은 `Idempotency-Key`를 써서, 응답을 못 받은 첫 요청이 사실 성공했어도 API가 첫 예약을 그대로 돌려줍니다.
- **그사이 다른 사람이 예약했거나 새벽 초기화로 시간이 사라졌으면**(409 · 404) 안내와 함께 시간 목록을 다시 불러옵니다.
- **시간은 항상 한국 시간으로 묶고 표시합니다.** 방문자의 컴퓨터 시간대와 관계없습니다.
- 공개 데모라 매일 04:00에 예약을 모두 지우고 14일치 시간을 다시 채웁니다.

### 관리자 예약 관리와 서비스 간 인증

관리자 화면(`/admin/visits`, `/admin/visits/slots`)에서 API의 예약과 예약 가능 시간을 관리합니다. 예약 목록(상태 필터 · "더 보기" 페이징)과 두 번 눌러야 취소되는 취소 버튼, 한국 시간 기준 시간표에서 시간 추가(날짜 · 시각 · 길이) · 삭제를 지원합니다. 예약 목록에는 알림 열이 있어 발송됨 · 대기 · 재시도 n회 · 실패 · 건너뜀(하루 상한) 상태와 마지막 오류를 보여 주고, 위쪽에는 오늘의 알림 요약(발송 · 대기 · 실패 · 건너뜀 · 남은 한도)이 나옵니다. 요약을 못 불러와도 예약 목록은 그대로 보이며, 데모 계정의 알림 상태는 예시입니다. API는 별도 서비스라서 **jayeon 서버가 관리자의 Supabase 액세스 토큰을 `Authorization: Bearer`로 그대로 전달하고, API가 직접 검증**합니다. 공유 비밀 값은 없습니다.

```mermaid
flowchart LR
  Admin["관리자 (로그인)"] -->|"Supabase 세션"| Next["jayeon 서버<br/>Server Components · Actions"]
  Next -->|"Authorization: Bearer<br/>Supabase 액세스 토큰"| API["visit-booking-api"]
  API -->|"JWKS 검증<br/>ES256 · iss · aud=authenticated"| JWKS["Supabase Auth<br/>JWKS"]
  Hook["custom_access_token_hook<br/>profiles.role → app_role"] -.->|"토큰 발급 시 클레임 추가"| JWKS
```

- **토큰 서명은 API가 공개키로 확인합니다.** 발급자는 `<SUPABASE_URL>/auth/v1`, audience는 `authenticated`이고, 공개키는 Supabase의 JWKS에서 받습니다. 그래서 API에는 비밀 키 없이 `SUPABASE_URL`만 있으면 됩니다.
- **역할은 토큰의 `app_role` 클레임으로 전달합니다.** Supabase Custom Access Token Hook(`public.custom_access_token_hook`, 마이그레이션 `20261210000001_access_token_hook.sql`)이 `profiles.role`을 토큰에 넣습니다.
- **데모 계정은 시드 예약만 보고 취소합니다.** 미래의 데모 시간은 20개까지 추가할 수 있고, 데모 계정이 만든 시간만 지울 수 있습니다. 실제 방문자의 예약은 보이지 않으며, 매일 04:00(KST)에 API 저장소의 GitHub Actions 작업이 시드 예약 5건(1건 취소됨) 상태로 되돌립니다.
- **API가 잠들어 있으면** "예약 서버를 깨우는 중입니다 (최대 1분)"을 보여주고, 실패하면 다시 시도하거나 다시 로그인하라는 안내를 띄웁니다.
- **요청 ID로 두 서비스의 로그를 잇습니다.** 관리자 화면의 API 호출마다 `X-Request-Id: jy-<uuid>`를 보내고, API는 그 값을 응답과 자기 로그에 그대로 씁니다. 호출이 실패하면 jayeon 서버가 같은 ID로 `visit api call failed`(경로 · 상태 · 오류 코드 · 걸린 시간, 4xx는 warn, 5xx · 네트워크 오류는 error)를 남기므로, Vercel 로그에서 본 ID로 Render 로그의 같은 요청을 찾을 수 있습니다. 서버 로그는 [`lib/log.ts`](lib/log.ts)로 한 줄에 JSON 하나씩 남깁니다.
- 서버 전용 환경 변수 `VISIT_API_URL`로 API 주소를 지정합니다(없으면 `NEXT_PUBLIC_VISIT_API_URL`).
- **배포할 때**: 마이그레이션(`npx supabase login` 후 `npx supabase db push --remote`, `--remote`가 없으면 로컬 DB에 적용됩니다)을 먼저 적용한 뒤 Supabase 대시보드 → Authentication → Hooks → Customize Access Token (JWT) Claims → Postgres → `public.custom_access_token_hook`을 켜야 합니다. 훅을 켜기 전에 발급된 토큰에는 `app_role`이 없습니다. API(Render)에는 `SUPABASE_URL`이 필요합니다. 잠든 API를 깨우는 동안 서버 함수가 끊기지 않도록 `/admin/visits`와 `/admin/visits/slots` 페이지에 `maxDuration = 90`(초)을 설정했습니다(Vercel 함수 시간 제한은 이 값 이상이어야 합니다).

### 권한 (RLS)

| 테이블 · 동작 | 방문자(anon) | demo | staff | owner |
| --- | --- | --- | --- | --- |
| inquiries 읽기 | ✗ | 시드 문의만 | 전체 | 전체 |
| inquiries 수정 (`status` · `assignee_id` 컬럼만) | ✗ | 시드 문의만, 데모 한도 안에서 | 전체 | 전체 |
| inquiries 추가 | API 경유(service role)만 | ✗ | ✗ | ✗ |
| inquiries 삭제 | ✗ | **✗** | ✗ | ✓ |
| inquiry_notes 추가 | ✗ | 본인 이름 · 300자, 데모 한도 안에서 | 본인 이름 | 본인 이름 |
| profiles 읽기 / 역할 변경 | ✗ / ✗ | 이름 · 역할 / ✗ | 이름 · 역할 / ✗ | 전체 / ✓ |
| works 읽기 | 공개 · 데모 아님 | 전체 (관리자 정책 "admins read all works") | 전체 | 전체 |
| works 추가 · 수정 | ✗ | 데모 실적만, 5개까지 | ✓ | ✓ |
| works 삭제 | ✗ | 본인 데모 실적만 | **✗** | ✓ |
| faqs 읽기 | 공개 · 실제만 | 데모 사본만 | 실제만 | 실제만 |
| faqs 추가 · 수정 | ✗ | 데모 사본만, 20개까지 | ✓ | ✓ |
| faqs 삭제 | ✗ | 데모 사본만 | **✗** | ✓ |
| site_stats 읽기 | 실제만 | 데모 사본만 | 실제만 | 실제만 |
| site_stats 수정 | ✗ | 데모 사본만 | 실제만 | 실제만 |
| site_stats 추가 · 삭제 | ✗ | ✗ | ✗ | ✗ |
| work_images 추가 · 순서 · 삭제 | ✗ | 데모 실적만, 실적당 10장 · 업로드 30장 | ✓ (실적당 10장) | ✓ (실적당 10장) |

`tests/integration/rls-inquiries.test.ts`와 시공실적용 RLS 테스트가 역할별 테스트 사용자를 만들어 실제 DB에서 허용 · 거부를 검증합니다.

### 공개 문의 API

```http
POST /api/inquiries
Content-Type: application/json

{ "name": "홍길동", "phone": "010-1234-5678", "category": "steel",
  "area": "데모시", "detail": "창고 신축 견적 부탁드립니다.", "agree": true }
```

| 상태 | 본문 | 언제 |
| --- | --- | --- |
| 201 | `{ "ok": true }` | 저장됨 (허니팟에 걸린 봇에게도 같은 응답) |
| 400 | `{ "error": { "code": "bad_request", … } }` | JSON이 아니거나 10 KB 초과 |
| 422 | `{ "error": { "code": "validation_failed", "fields": { "phone": "…" } } }` | 입력 검증 실패 (폼과 같은 Zod 스키마) |
| 429 | `{ "error": { "code": "rate_limited", … } }` + `Retry-After` | 같은 IP 10분에 3건 또는 전체 하루 200건 초과 |
| 500 | `{ "error": { "code": "internal", "message": "잠시 후 다시 시도해 주세요." } }` | 내부 오류 (상세 내용은 서버 로그에만) |

- IP는 솔트와 함께 SHA-256으로 해시해서 저장합니다. 원래 IP는 저장하지 않습니다.
- 횟수 확인과 저장은 DB 함수 하나에서 한 트랜잭션으로 처리합니다. 검증에 실패한 요청은 횟수에 들어가지 않습니다.
- 저장한 뒤 응답과 상관없이 sitequote로 전달합니다([7단계](#7단계-sitequote-연동)). 응답은 바뀌지 않습니다.

### service role을 어디서 왜 쓰나

공개 폼은 로그인 없이 문의를 저장해야 하므로, 서버에 DB 쓰기 권한이 필요합니다. anon 키로 부르는 DB 함수를 만들면 앱에 관리자 키가 없어도 되지만, anon 키는 공개 값이라서 누구나 API를 거치지 않고 그 함수를 직접 부를 수 있습니다. 그러면 IP 횟수 제한과 허니팟을 건너뛰게 됩니다.

그래서 service role 키는 **서버 전용 모듈 두 개에만** 두었습니다.

- `lib/supabase/admin.ts` — 문의 저장(`submitInquiry`)과 sitequote 전달 차지 · 결과 저장(`claimForwards` · `saveForward`, 7단계) 세 가지만 내보내고, `app/api/inquiries/route.ts`와 `app/api/cron/forward-inquiries/route.ts`에서만 import합니다.
- `lib/supabase/imageStore.ts`(3단계) — 변환한 이미지를 `portfolio` · `portfolio-demo` 버킷에 쓰고 지우는 일만 합니다. `app/admin/(panel)/works/actions.ts`와 `photoActions.ts`에서만 import합니다. 로그인한 사용자에게 버킷 쓰기 정책을 주지 않으려고 파일 저장만 이 모듈로 분리했고, 실적과 사진 행은 여전히 사용자 세션과 RLS로 씁니다.

이 규칙은 단위 테스트(`serviceRoleIsolation.test.ts`)가 강제합니다. 다만 키 자체는 DB의 모든 권한을 가집니다. "문의 저장만 한다", "이미지 파일만 다룬다"는 보장은 Postgres 권한이 아니라 **코드 격리와 테스트**에서 나옵니다.

### 데모 계정의 한계

- 데모 계정은 모두가 같이 쓰는 공개 계정입니다. 매일 03:00(KST)에 시드 문의 · 메모가 초기 상태로 돌아가고, 공개 폼으로 들어온 문의는 7일 뒤 지워집니다.
- 데모 계정에는 공개 폼으로 들어온 문의가 보이지 않습니다. 미리 넣어 둔 가짜 문의 12건만 보입니다.
- **데모 실적과 사진은 공개 사이트에 나가지 않습니다.** 데모가 만든 실적은 `is_demo`로 표시되어 공개 읽기 정책에서 빠지고, 사진은 비공개 버킷 `portfolio-demo`에만 저장됩니다. 시드 실적은 읽기만 가능하고(수정 · 삭제하면 "DB 권한으로 차단됨"), 데모는 실적 5개 · 초기화 사이 업로드 30장 · 실적당 10장까지이고, 올리는 도중의 임시 원본 파일도 10개까지만 둘 수 있습니다(스토리지 정책이 막습니다). 업로드 30장 한도는 사진을 내려받아 변환하기 전에 먼저 확인합니다. 매일 03:00(KST)에 데모 실적 · 파일 · 남은 업로드 임시 파일이 지워집니다.
- 도배를 막으려고 데모 메모는 300자로 제한하고, 데모 계정이 남기는 이력(메모 + 상태 변경)은 초기화 사이 총 100건까지만 허용합니다. 내용 검열은 하지 않습니다.
- 데모 사용자가 비밀번호를 바꿀 수 있어서, 30분마다 데모 계정 정보를 원래대로 되돌립니다. 그래서 잠겨도 최대 30분입니다. 로그아웃은 `local` 범위라서 다른 방문자의 세션은 끊기지 않습니다.
- GitHub는 저장소 활동이 60일 동안 없으면 예약 워크플로를 자동으로 끕니다. 그러면 Actions 탭에서 다시 켜야 합니다.

## 데이터 모델 (공개 콘텐츠)

```mermaid
erDiagram
  categories ||--o{ works : "category_slug"
  regions |o--o{ works : "region_code"
  works ||--o{ work_images : "work_id (cascade)"
  categories {
    text slug PK
    text label
    int sort_order
  }
  works {
    bigint id PK
    int legacy_id UK "원본 사진 번호"
    text category_slug FK
    text title
    text region_code FK
    text status "in_progress · completed"
    date started_on
    date completed_on
    text scale
    text client_type
    text summary
    bool is_featured "대표 실적"
    text cover_path
    bool is_published
    bool is_seed
    bool is_demo "데모 실적 여부"
    int sort_order
  }
  regions {
    text code PK
    text sido
    text name
    float lat
    float lng
    int sort_order
  }
  work_images {
    bigint id PK
    bigint work_id FK
    text path
    text thumb_path
    int width
    int height
    int sort_order
  }
  faqs {
    bigint id PK
    text question
    text answer
    int sort_order
    bool is_published
    bool is_seed
    bool is_demo "데모 사본 여부"
  }
  site_stats {
    text key PK "기본키는 (key, is_demo)"
    bool is_demo PK
    text label
    int value
    text suffix
    int sort_order
  }
```

**RLS** — 모든 테이블에 RLS를 켜고, 공개 정책은 **읽기만** 열어 둡니다. `faqs` · `site_stats`의 공개 읽기는 `anon`에게만 열려 있습니다.

- `works` · `faqs`: `is_published = true`이고 데모 사본이 아닌 행만 (`works`는 `anon` · `authenticated`, `faqs`는 `anon`만)
- `site_stats`: 데모 사본이 아닌 행만 (`anon`만)
- `work_images`: 소속 시공실적이 공개된 경우에만 (`anon` · `authenticated`)
- 쓰기는 관리자가 RLS를 통해 합니다 (`works`는 3단계, `faqs` · `site_stats`는 4단계). 시드와 초기화 스크립트는 그대로 `service_role`을 씁니다

RLS 동작은 `tests/integration/rls-public.test.ts`가 실제 DB에 대고 검증합니다(비공개 행 숨김, anon 쓰기 거부 등).

## 기술 스택

| 영역 | 사용 |
| --- | --- |
| 프레임워크 | Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript |
| 백엔드 | Supabase (Postgres · RLS · Auth · Storage), `@supabase/ssr`, Route Handler, Server Actions, Zod, Supabase CLI 마이그레이션 |
| 스타일 · 모션 | SCSS(원본 이식, 색은 `_variables.scss` 토큰으로 일원화), GSAP ScrollTrigger, Lenis, Swiper |
| 테스트 | Vitest (unit: jsdom / integration: 실제 DB), Playwright (E2E) |
| CI · 운영 | GitHub Actions — check(lint · typecheck · unit · build) / integration / e2e(DB는 CI 안의 로컬 Supabase), 데모 초기화 예약 작업 |

## 로컬 실행

Docker 없이 **호스팅된 Supabase 개발 프로젝트**를 씁니다.

```bash
npm install
cp .env.example .env.local      # Supabase URL · 키, RATE_LIMIT_SALT, OWNER_* · DEMO_* 계정 값, 방문 예약 API 주소(VISIT_API_URL) 입력
npx supabase link --project-ref <ref>
npx supabase db push --remote   # 마이그레이션 적용 (--remote가 없으면 로컬 DB에 적용)
npm run seed                    # 카테고리 · 시공실적 93건 · FAQ · 숫자 + 이미지, 관리자 계정 2개 · 시드 문의 12건 (운영 DB에서는 처음 한 번만, 아래 주의 참고)
npm run dev
```

- **`npm run seed`는 운영 DB에서 처음 한 번만 쓰세요.** 시드 실적(`is_seed`)을 통째로 교체하므로, 이후 CMS로 시드 실적을 고쳤다면 그 변경이 덮어써집니다. 4단계 이후에는 운영 DB에 돌리면 **관리자가 입력한 실제 메인 숫자도 `stats.json` 값으로 덮어쓰고**(upsert), 시드 FAQ를 다시 넣어 **고치거나 지운 FAQ가 되돌아오고 순서(`sort_order`)도 초기화**됩니다. 이미 운영 중인 DB에는 다시 돌리지 말고, 로컬 DB에서는 `npm run seed:local`을 자유롭게 쓰세요.
- 시드는 DB 함수 `reseed_public_content` 한 번으로 **한 트랜잭션** 안에서 교체합니다. 중간에 실패하면 롤백되어 공개 사이트가 빈 목록을 보지 않습니다. 중단된 테스트가 남긴 `__test__` 행도 함께 정리합니다.
- 공개 페이지는 `cacheLife("max")`로 캐시되므로, **배포된 사이트에 재시드 결과를 반영하려면 다시 배포**해야 합니다(관리자가 실적을 바꾸면 3단계의 `updateTag`로 즉시 갱신됩니다).
- 통합 테스트는 **로컬 Supabase**(Docker)에서 돌립니다. 테스트가 행을 만들고 지우므로 공개 데모 DB와 분리했고, 로컬 주소가 아니면 실행을 거부합니다(일부러 원격에서 돌릴 때만 `ALLOW_REMOTE_TEST_DB=1`). CI도 같은 방식입니다.

```bash
npx supabase start              # Docker 필요. 마이그레이션까지 적용
npm run env:test                # supabase status → .env.test.local (로컬 URL · 키)
npm run seed:local              # 로컬 DB에 시드 (계정 값은 .env.local에서 읽음)
npm run test:int
```

| 명령 | 내용 |
| --- | --- |
| `npm run test:unit` | 컴포넌트 · 유틸 단위 테스트 (관리자 예약 · 시간 입력 · 포맷, 실적 폼 · 이미지 한도 · service role 격리 포함) |
| `npm run test:int` | RLS(문의 · 실적 · FAQ · 사이트 숫자, 역할별) · Storage 정책 · 이미지 저장 · 문의 RPC · 초기화(데모 사본 재생성 포함) · API · 액세스 토큰 훅 클레임 통합 테스트 (로컬 Supabase, 위 순서 참고) |
| `npm run reset` | 데모 초기화 (`-- --credentials-only`: 데모 계정 정보만 복구) |
| `npm run build && npm run test:e2e` | 공개 페이지 · 문의 제출 · 관리자(로그인, 목록, 상세, 데모 삭제 차단, 예약 관리, 시공실적 등록 → 사진 업로드 → 공개 페이지 반영, FAQ · 사이트 설정 `admin-content.spec.ts`: owner 변경은 공개 반영, demo 변경은 공개 안 됨, 로그인한 owner도 공개 페이지 정상) E2E (포트 3100). 실적 CMS 시나리오는 별도 Playwright 프로젝트 `works-cms`가 기존 스위트 뒤에 실행하고, 만든 실적은 테스트가 직접 지웁니다. 예약 API는 `tests/e2e/fake-visit-api.mjs` 가짜 서버(포트 4100)로 대체하고 Playwright `webServer`가 함께 띄웁니다. `FORBIDDEN_STRINGS`가 있으면 실제 회사 정보 노출 검사도 실행 |

지도 키(`NEXT_PUBLIC_NAVER_MAP_KEY`, `NEXT_PUBLIC_KAKAO_MAP_KEY`)는 선택입니다. 없으면 주소와 "지도 앱에서 길찾기" 링크가 대신 보입니다.

## 배포 메모 (3~4단계)

순서가 중요합니다. Vercel은 main에 머지하면 바로 배포하고 `/admin/works`는 새 컬럼이 있어야 동작하므로, **머지보다 마이그레이션이 먼저**입니다.

1. main에 머지하기 **전에** 새 마이그레이션을 운영 Supabase에 적용합니다: `npx supabase db push --remote`(로그인 필요).
2. 버킷 `uploads` · `portfolio-demo`와 스토리지 정책이 생겼는지 대시보드에서 확인합니다.
3. Vercel에 `SUPABASE_SERVICE_ROLE_KEY`가 서버 전용 환경 변수로 설정되어 있는지 확인합니다(`NEXT_PUBLIC_` 접두사 금지).
4. 그다음 main에 머지합니다. 공개 페이지는 `cacheLife("max")`로 캐시되므로 머지로 일어나는 재배포가 곧 반영 시점입니다.

4단계(FAQ · 사이트 설정)도 같은 순서입니다. `/admin/faqs` · `/admin/settings`는 새 컬럼(`is_demo`)과 DB 함수(`move_faq` · `save_site_stats`)가 있어야 하므로, (1) 머지 전에 `npx supabase db push --remote`로 4단계 마이그레이션(`20261212000001` ~ `20261212000004`)을 적용하고, (2) 그다음 main에 머지하고, (3) 데모 사본을 만들도록 초기화 워크플로(`reset.yml`)를 한 번 실행합니다.

5단계(시공실적 상세 · 지도)도 같은 원칙입니다. 새 컬럼과 `regions` 테이블이 있어야 하므로 (1) 머지 전에 `npx supabase db push --remote`로 마이그레이션 `20261213000001` ~ `20261213000003`(컬럼 · `regions` · 시드 상세 정보)을 적용하고(`location`은 아직 남아 있어 배포된 기존 관리자 코드가 계속 동작), (2) main에 머지하고, (3) 초기화 워크플로(`reset.yml`)를 실행하고(데모 데이터만 초기화합니다. 시드 실적 93건의 상세 정보는 마이그레이션 `20261213000003`으로 이미 들어가며, **운영에 `npm run seed`를 돌리지 마세요**. 위 경고처럼 관리자가 고친 내용이 덮어써집니다), (4) 운영에서 상세 · 필터 · 지도를 확인하고 데모 계정으로 새 필드를 저장해 공개 사이트에 나오지 않는지 봅니다. `db push` 직후에는 SQL로 `select count(*) from works where is_seed and region_code is null;`이 0인지, 대표(`is_featured`) 실적이 6건인지 확인합니다.

## 트러블슈팅

실제로 겪은 것만 적었습니다.

<details>
<summary><b>service_role로도 <code>permission denied for table works</code></b></summary>

RLS 정책만 만들면 될 줄 알았는데, 시드 스크립트(`service_role`)의 쓰기가 실패했습니다. 이 프로젝트에서는 새 테이블에 기본 권한이 자동으로 붙지 않아서, RLS보다 앞 단계인 테이블 권한(GRANT)이 비어 있었습니다. → `anon` · `authenticated`에는 `select`만, `service_role`에는 전체 권한을 주는 마이그레이션을 따로 추가했습니다(`20261207000002_public_content_grants.sql`). RLS는 "어떤 행"을, GRANT는 "어떤 동작"을 막는다는 걸 이때 확실히 정리했습니다.
</details>

<details>
<summary><b>Supabase가 응답하지 않으면 페이지 렌더가 멈춤</b></summary>

"조회 실패 시 빈 목록" 테스트를 닫힌 포트(`127.0.0.1:9`)로 돌렸더니, 에러가 아니라 테스트 타임아웃이 났습니다. 연결이 늘어지면 `try/catch`까지 오지도 않습니다. → 공개 클라이언트의 `fetch`에 `AbortSignal.timeout(8000)`을 걸고, 호출하는 쪽의 abort 신호와 `AbortSignal.any`로 합쳤습니다.
</details>

<details>
<summary><b>CI에서만 <code>PageProps</code> 타입이 없다는 에러</b></summary>

`PageProps<"/portfolio">` 같은 라우트 타입은 `next build` 때 생성됩니다. 로컬에서는 빌드한 적이 있어서 통과했지만, CI는 깨끗한 상태에서 빌드보다 typecheck를 먼저 돌립니다. → `typecheck`를 `next typegen && tsc --noEmit`으로 바꿨습니다.
</details>

<details>
<summary><b>JS가 꺼지면 스크롤 등장 요소가 안 보임</b></summary>

원본은 `[data-reveal]`을 CSS로 숨겨 두고 JS가 보이게 했습니다. SSR에서는 JS가 늦거나 꺼지면 내용이 사라집니다. → `<head>`의 인라인 스크립트가 `html.js-reveal` 클래스를 붙였을 때만 숨기도록 바꾸고, reduced-motion · no-JS에서 `opacity: 1`인지 E2E로 확인합니다.
</details>

<details>
<summary><b>관리자 페이지 프리렌더 중 <code>Date.now()</code> 에러</b></summary>

`next start`로 `/admin`을 열면 "Route "/admin": Next.js encountered the unstable value `Date.now()` while prerendering" 에러가 서버 로그에 찍혔습니다. `cookies()`를 먼저 읽었는데도 그랬습니다. 이 프로젝트는 `partialPrefetching`을 켜 두었는데, 이때 Next는 쿠키까지 넣은 상태로 "런타임 프리렌더"를 한 번 더 돌립니다. 그 안에서 Supabase Auth 클라이언트가 토큰 만료를 확인하려고 `Date.now()`를 읽은 것이 원인이었습니다. → 관리자 데이터는 미리 가져올 이유가 없으므로, 세션 클라이언트를 만들기 전에 `await connection()`을 호출해 그 지점에서 프리렌더를 멈추게 했습니다.
</details>

<details>
<summary><b>대시보드에서 목록으로 이동했는데 E2E가 표를 두 개 찾음</b></summary>

대시보드에서 상태 카드를 눌러 목록으로 가면, 테스트가 상태 배지를 8개(목록 3개 + 대시보드 5개) 찾았습니다. 처음에는 이전 페이지가 안 지워지는 버그인 줄 알았습니다. 확인해 보니 `cacheComponents`가 켜진 Next 16은 뒤로 가기를 빠르게 하려고 **이전 경로를 React `<Activity>`로 숨긴 채 남겨 둡니다**. 화면에는 보이지 않습니다. → 버그가 아니므로 앱은 그대로 두고, E2E에서 `:visible`로 보이는 요소만 세거나 id로 요소를 지정하도록 고쳤습니다.
</details>

<details>
<summary><b><code>supabase start</code>가 <code>postgrest:v17.1 not found</code>로 실패</b></summary>

로컬 DB를 처음 띄울 때 PostgREST 이미지를 어느 레지스트리에서도 찾지 못했습니다. `supabase link`를 하면 CLI가 원격 프로젝트의 버전을 `supabase/.temp/rest-version`에 적어 두고 로컬에서도 그 버전을 받으려 하는데, 원격이 보고한 `v17.1`이라는 태그의 이미지는 배포되어 있지 않았습니다. → git에 올라가지 않는 캐시 파일이므로 `rest-version`을 지우면 CLI 기본 버전으로 정상 실행됩니다. 다시 `link`하면 되살아날 수 있습니다.
</details>

## 로드맵

- [x] **1단계** — 공개 사이트 8페이지 이식, 시공실적 · FAQ · 숫자를 Supabase에서 읽기, RLS, CI
- [x] **2단계** — 문의 접수 API(Route Handler · Zod · 요청 횟수 제한 · 허니팟) + 관리자 로그인 · 문의 관리, 역할별 RLS, 데모 계정 · 야간 초기화
- [x] **방문 예약** — 별도 배포한 visit-booking-api 연동(CORS · 콜드 스타트 · 멱등성 키 · 매일 데모 초기화)
- [x] **관리자 예약 관리** — 예약 목록 · 취소, 예약 시간 추가 · 삭제, Supabase 토큰을 API가 JWKS로 직접 검증하는 서비스 간 인증
- [x] **3단계** — 시공실적 CMS + 이미지 업로드 · 썸네일 처리, `updateTag`로 공개 페이지 즉시 갱신, 데모 실적은 비공개 버킷에 격리
- [x] **4단계** — FAQ · 사이트 설정 관리, `updateTag`로 공개 페이지 즉시 갱신, 데모는 실제 값의 복사본에서만 수정, 테스트 보강
- [x] **5단계** — 시공실적 상세 페이지 · 검색 · 연도/상태 필터 · 시·군·구 지도(`regions`) · 메인 대표 실적, 시드는 id를 유지한 채 데모 상세 정보로 재시드
- [x] **6단계** — 메인 신뢰 · 전환: 메인 8 → 15개 섹션, 견적문의 · 방문예약 동선과 모바일 하단 상담 바, 시공 지역 · FAQ 미리보기(실제 데이터), 인증 · 후기 · 연혁 · 협력사(데모 표시)
- [x] **운영 관측** — 서버 로그를 JSON 한 줄 형식으로 통일, 예약 API 호출에 요청 ID를 붙여 Vercel · Render 로그를 연결, UptimeRobot 가동 확인(API · API DB 상태 · 메인 페이지, 실패 시 메일 알림)
- [x] **디자인 정리** — 무채색 글자 · 제각각이던 어두운 섹션을 로고 그린 기준 토큰으로 통일하고, 섹션 면을 '자연 + 건축' 소재 색(소나무 · 이끼 · 흙 · 콘크리트 · 철골)으로 재배치, 모든 조합 WCAG AA
- [x] **7단계** — sitequote 연동: 견적문의를 응답 뒤 sitequote 데모로 전달, UptimeRobot 5분 재시도 · 백오프 · 영구 실패, DB 함수로 중복 전송 방지, 관리자 전달 상태, 동의 문구
- [x] **사이트 품질** — 모바일 Lighthouse 서브 페이지 성능 60~79 → 94~97 · 메인 74 → 93(6단계 후 운영 주소), 접근성 100, robots · sitemap · OG 이미지

## 문서

- 전체 설계: [`docs/superpowers/specs/2026-12-07-jayeon-platform-design.md`](docs/superpowers/specs/2026-12-07-jayeon-platform-design.md) · 1단계 계획: [`docs/superpowers/plans/2026-12-07-stage1-public-site.md`](docs/superpowers/plans/2026-12-07-stage1-public-site.md)
- 2단계 설계: [`docs/superpowers/specs/2026-12-07-stage2-inquiries-admin-design.md`](docs/superpowers/specs/2026-12-07-stage2-inquiries-admin-design.md) · 계획: [`docs/superpowers/plans/2026-12-07-stage2-inquiries-admin.md`](docs/superpowers/plans/2026-12-07-stage2-inquiries-admin.md)
- 방문 예약 설계: [`docs/superpowers/specs/2026-12-08-visit-booking-design.md`](docs/superpowers/specs/2026-12-08-visit-booking-design.md) · 계획: [`docs/superpowers/plans/2026-12-08-visit-booking.md`](docs/superpowers/plans/2026-12-08-visit-booking.md)
- 관리자 예약 관리 설계: [`docs/superpowers/specs/2026-12-08-visit-admin-design.md`](docs/superpowers/specs/2026-12-08-visit-admin-design.md) · 계획: [`docs/superpowers/plans/2026-12-09-visit-admin.md`](docs/superpowers/plans/2026-12-09-visit-admin.md)
- 3단계 설계: [`docs/superpowers/specs/2026-12-09-stage3-works-cms-design.md`](docs/superpowers/specs/2026-12-09-stage3-works-cms-design.md) · 계획: [`docs/superpowers/plans/2026-12-09-stage3-works-cms.md`](docs/superpowers/plans/2026-12-09-stage3-works-cms.md)
- 4단계 설계: [`docs/superpowers/specs/2026-12-10-stage4-faq-settings-design.md`](docs/superpowers/specs/2026-12-10-stage4-faq-settings-design.md) · 계획: [`docs/superpowers/plans/2026-12-10-stage4-faq-settings.md`](docs/superpowers/plans/2026-12-10-stage4-faq-settings.md)
- 사이트 품질 설계: [`docs/superpowers/specs/2026-12-10-site-quality-design.md`](docs/superpowers/specs/2026-12-10-site-quality-design.md) · 계획: [`docs/superpowers/plans/2026-12-10-site-quality.md`](docs/superpowers/plans/2026-12-10-site-quality.md)
- 5단계 설계: [`docs/superpowers/specs/2026-12-11-portfolio-upgrade-design.md`](docs/superpowers/specs/2026-12-11-portfolio-upgrade-design.md) · 계획: [`docs/superpowers/plans/2026-12-11-portfolio-upgrade.md`](docs/superpowers/plans/2026-12-11-portfolio-upgrade.md)
- 6단계 설계: [`docs/superpowers/specs/2026-12-11-home-trust-design.md`](docs/superpowers/specs/2026-12-11-home-trust-design.md) · 계획: [`docs/superpowers/plans/2026-12-11-home-trust.md`](docs/superpowers/plans/2026-12-11-home-trust.md)
