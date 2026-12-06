# jayeon-platform

> 직접 퍼블리싱한 건설사 정적 홈페이지를 **Next.js + Supabase 풀스택**으로 다시 만드는 포트폴리오 프로젝트

[![CI](https://github.com/xoxoworld/jayeon-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/xoxoworld/jayeon-platform/actions/workflows/ci.yml)

- **데모**: https://jayeon-platform.vercel.app
- **원본 사이트(정적)**: [xoxoworld/JAYEON-CONSTRUCTION](https://github.com/xoxoworld/JAYEON-CONSTRUCTION) — Vite 멀티 페이지 · SCSS · Vanilla JS · GSAP / Swiper / Lenis
- **현재 단계**: 1단계 완료 — 공개 사이트 이식 + DB 읽기

> ⚠️ 실제 회사가 운영에 쓰지 않는 데모입니다. 전화번호 · 이메일 · 주소는 모두 가짜 값이니 실제 정보를 입력하지 마세요.

---

## 왜 만들었나

원본 사이트는 정적 사이트라서 운영할 때 세 가지가 불편했습니다.

| 문제 | 원본 | 이 프로젝트 |
| --- | --- | --- |
| 견적문의가 쌓이지 않음 | Web3Forms로 대표 메일에 바로 전송, 이력 · 상태 관리 불가 | 문의 API + 관리자 문의 관리 (2단계) |
| 시공실적 추가가 개발자 작업 | 이미지 변환 → JS 데이터 파일 수정 → 재배포 | DB + Storage 기반 목록 (1단계) → 관리자 CMS (3단계) |
| 숫자 · FAQ 하드코딩 | HTML에 직접 작성 | DB에서 읽고 캐시 (1단계) → 관리자 수정 (4단계) |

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
- **캐시 태그를 미리 붙여 두었습니다.** 2~4단계의 관리자 수정(Server Actions)이 `updateTag()`로 해당 데이터만 바로 갱신하게 하려는 준비입니다.
- `/portfolio`는 `?cat=` 때문에 요청 데이터가 필요해서 **부분 프리렌더(PPR)** 되고, 나머지 페이지는 정적으로 프리렌더됩니다.

## 데이터 모델 (공개 콘텐츠)

```mermaid
erDiagram
  categories ||--o{ works : "category_slug"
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
    text location
    date completed_on
    text cover_path
    bool is_published
    bool is_seed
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
  }
  site_stats {
    text key PK
    text label
    int value
    text suffix
    int sort_order
  }
```

**RLS** — 모든 테이블에 RLS를 켜고, `anon` · `authenticated`에는 **읽기만** 허용합니다.

- `works` · `faqs`: `is_published = true`인 행만
- `work_images`: 소속 시공실적이 공개된 경우에만
- 쓰기 정책 없음 → 시드 스크립트만 `service_role`로 씁니다 (관리자 쓰기 정책은 2단계에서 추가)

RLS 동작은 `tests/integration/rls-public.test.ts`가 실제 DB에 대고 검증합니다(비공개 행 숨김, anon 쓰기 거부 등).

## 기술 스택

| 영역 | 사용 |
| --- | --- |
| 프레임워크 | Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript |
| 백엔드 | Supabase (Postgres · RLS · Storage), Supabase CLI 마이그레이션 |
| 스타일 · 모션 | SCSS(원본 이식), GSAP ScrollTrigger, Lenis, Swiper |
| 테스트 | Vitest (unit: jsdom / integration: 실제 DB), Playwright (E2E) |
| CI | GitHub Actions — check(lint · typecheck · unit · build) / integration / e2e, DB는 CI 안의 로컬 Supabase |

## 로컬 실행

Docker 없이 **호스팅된 Supabase 개발 프로젝트**를 씁니다.

```bash
npm install
cp .env.example .env.local      # Supabase URL · anon 키 · service_role 키 입력
npx supabase link --project-ref <ref>
npx supabase db push            # 마이그레이션 적용
npm run seed                    # 카테고리 · 시공실적 93건 · FAQ · 숫자 + 이미지 업로드 (여러 번 실행해도 안전)
npm run dev
```

- 시드는 DB 함수 `reseed_public_content` 한 번으로 **한 트랜잭션** 안에서 교체합니다. 중간에 실패하면 롤백되어 공개 사이트가 빈 목록을 보지 않습니다. 중단된 테스트가 남긴 `__test__` 행도 함께 정리합니다.
- 공개 페이지는 `cacheLife("max")`로 캐시되므로, **배포된 사이트에 재시드 결과를 반영하려면 다시 배포**해야 합니다(관리자 수정 시 `updateTag`로 즉시 갱신하는 것은 3단계).
- 통합 테스트는 시드 행을 건드리지 않고, 직접 만든 `__test__` 행만 쓰고 지웁니다. 그래도 공개 데모와 같은 DB를 쓰므로, 여력이 되면 개발용 Supabase 프로젝트를 따로 두는 것이 안전합니다.

| 명령 | 내용 |
| --- | --- |
| `npm run test:unit` | 컴포넌트 · 유틸 단위 테스트 |
| `npm run test:int` | RLS · 데이터 계층 통합 테스트 (`.env.local`의 DB 사용) |
| `npm run build && npm run test:e2e` | 8개 페이지 E2E (포트 3100). `FORBIDDEN_STRINGS`가 있으면 실제 회사 정보 노출 검사도 실행 |

지도 키(`NEXT_PUBLIC_NAVER_MAP_KEY`, `NEXT_PUBLIC_KAKAO_MAP_KEY`)는 선택입니다. 없으면 주소와 "지도 앱에서 길찾기" 링크가 대신 보입니다.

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

## 로드맵

- [x] **1단계** — 공개 사이트 8페이지 이식, 시공실적 · FAQ · 숫자를 Supabase에서 읽기, RLS, CI
- [ ] **2단계** — 문의 접수 API(Route Handler · Zod · 요청 횟수 제한 · 허니팟) + 관리자 로그인 · 문의 관리
- [ ] **3단계** — 시공실적 CMS + 이미지 업로드 · 썸네일 처리, `updateTag`로 공개 페이지 즉시 갱신
- [ ] **4단계** — FAQ · 사이트 설정 관리, 데모 데이터 야간 초기화, 테스트 보강

## 문서

- 설계: [`docs/superpowers/specs/2026-12-07-jayeon-platform-design.md`](docs/superpowers/specs/2026-12-07-jayeon-platform-design.md)
- 1단계 계획: [`docs/superpowers/plans/2026-12-07-stage1-public-site.md`](docs/superpowers/plans/2026-12-07-stage1-public-site.md)
