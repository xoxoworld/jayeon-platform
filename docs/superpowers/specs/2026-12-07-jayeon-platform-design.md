# 자연건축 플랫폼 (jayeon-platform) — 설계 문서

작성일: 2026-12-07 · 상태: 검토 반영 완료 · 승인 대기

## 1. 왜 만드는가

프론트엔드 주니어(ESTsoft FE13 수료)가 **Next.js + Supabase를 쓰는 스타트업**에 "풀스택으로 일할 수 있다"는 근거를 보여주기 위한 **포트폴리오 프로젝트**다. 실제 회사가 운영에 쓰지 않는다.

소재는 본인이 퍼블리싱한 실제 고객 사이트 [JAYEON-CONSTRUCTION](https://github.com/xoxoworld/JAYEON-CONSTRUCTION)(Vite 멀티 페이지 · SCSS · Vanilla JS · GSAP/Swiper/Lenis)이다. 이 사이트에는 정적 사이트라서 생기는 운영 문제 3가지가 있다.

1. **견적문의가 쌓이지 않는다.** Web3Forms로 대표 메일에 바로 보내서 이력·상태 관리가 불가능하다.
2. **시공실적 추가가 개발자 작업이다.** 원본 넣기 → `npm run img` → `src/js/data/portfolio.js` 수정 → 재배포.
3. **숫자(업력 15 · 누적 시공 500 · 5 · 재의뢰율 92)와 FAQ가 HTML에 하드코딩**되어 있다.

이 문제를 Next.js + Supabase로 해결하는 과정을 보여주는 것이 프로젝트의 이야기다.

**성공 기준**
- 면접관이 README만 읽고 아키텍처 · ERD · 권한 설계 · 트러블슈팅을 파악할 수 있다.
- 데모 링크에서 30초 안에 관리자 화면에 들어가 **실제로 문의 상태를 바꾸고 메모를 남기고 시공실적을 등록해 볼 수 있다.** (데이터는 매일 밤 초기화)
- 면접에서 "왜 이렇게 설계했나"를 RLS, 캐시 무효화, 입력 검증 3가지로 설명할 수 있다.

## 2. 목표 / 비목표 / 실패 조건

**목표**
- 공개 사이트를 Next.js App Router로 옮긴다 (기존 SCSS · GSAP 자산 재사용).
- 견적문의 저장 + 관리자 상태 관리 (접수 → 상담 중 → 계약 / 종료).
- 시공실적 CMS: 관리자가 사진 업로드 → 자동 최적화 → 공개 페이지 즉시 반영.
- 사이트 설정(메인 숫자) · FAQ 관리.
- 역할 기반 권한을 **RLS로 DB 레벨에서** 강제한다.
- 테스트 + CI + 배포까지 갖춘다.

**비목표**
- 실제 회사 운영 (실제 고객 데이터, 실제 대표 메일 수신 없음)
- 결제, 다국어, 회원가입(관리자 계정은 초대/시드로만 생성)
- 별도 백엔드 서버(NestJS 등), 버전 매긴 REST API 계층 — 목표 회사의 일반적 구조가 아님

**실패 조건 (동작해도 실패)**
- 실제 회사 연락처나 실제 개인정보가 데모에 노출된다.
- 데모 계정으로 데이터를 지우거나 망가뜨릴 수 있다.
- 권한이 프론트 코드에서만 막혀 있고 DB에서는 열려 있다.
- README가 기능 나열뿐이고 "왜"와 "어떤 문제를 해결했나"가 없다.

## 3. 제약

- 스택: **Next.js(App Router, TypeScript) + Supabase(Postgres · Auth · Storage) + Vercel**. 무료 플랜 범위 안에서 운영.
- 공개 저장소. 비밀 키는 환경변수로만, 커밋 금지.
- 원본 저장소 JAYEON-CONSTRUCTION은 **수정하지 않는다.** 새 저장소에서 작업한다.
- 데모 데이터는 전부 가짜다. 회사명 '자연건축'과 시공 사진은 본인 작업물로 사용하되, 전화 · 메일 · 주소는 데모용 값으로 바꾼다.
- 혼자 만드는 프로젝트라 범위는 단계별로 끊는다(§7).

## 4. 접근 방식 (검토한 대안)

| 안 | 내용 | 장점 | 대가 | 결정 |
|---|---|---|---|---|
| **A. Next.js 통합** | 공개 사이트 + `/admin` + 공개 문의 엔드포인트를 Next.js 하나로. Supabase 연결 | 목표 회사의 실제 구조와 동일. SSR · 캐시 · RLS를 한 흐름으로 설명 가능 | 정적 사이트를 Next로 이식하는 작업 | **채택** |
| B. 정적 사이트 유지 + Next 관리자만 | 공개 사이트는 Supabase 직접 호출, 문의는 Edge Function | 작업량 최소 | SSR/캐싱 이야기가 빠지고 앱이 둘로 나뉨 | 기각 |
| C. A + `/api/v1` REST + OpenAPI | API 설계를 명시적으로 | API 역량 강조 | 목표 스택에서 부자연스러움, 작업량 증가 | 기각 (공개 문의 엔드포인트 1개로 API 역량을 보여줌) |

사용자가 A를 선택했다.

## 5. 설계

### 5.1 구조

```
[Vercel · Next.js App Router]
 ├─ (site)  공개 페이지: /, /company, /company/location, /business,
 │          /portfolio(?cat=), /guide, /contact, /contact/faq
 │          → 데이터는 "use cache" + cacheTag로 캐시
 ├─ /admin  관리자: 대시보드, 문의, 시공실적, FAQ, 사이트 설정
 │          → Server Actions로 변경 후 updateTag로 공개 페이지 즉시 갱신
 └─ POST /api/inquiries  공개 문의 접수 (Route Handler)
            → Zod 검증 · 요청 횟수 제한 · 허니팟 · 표준 에러 응답
                         ↓
[Supabase] Postgres(+RLS) · Auth(이메일 로그인) · Storage(portfolio 버킷)
```

- 공개 페이지의 데이터 조회는 **쿠키 없는 Supabase 클라이언트(anon 키)** 로 한다. `use cache` 안에서는 요청별 쿠키를 쓸 수 없기 때문이다. 관리자 쪽은 `@supabase/ssr`로 세션 쿠키를 쓴다.
- 문의 접수는 Server Action이 아니라 **Route Handler**로 둔다. 외부에서 호출 가능한 공개 API를 설계 · 검증 · 테스트한 경험을 보여주는 지점이다.

### 5.2 데이터 모델 (초안)

```
profiles        id(=auth.users.id) · name · role('owner'|'staff'|'demo') · created_at
inquiries       id · source('seed'|'public') · name · phone · category · area · detail · status('new'|'consulting'|'contracted'|'closed')
                · assignee_id → profiles · created_at · updated_at
inquiry_notes   id · inquiry_id → inquiries · author_id → profiles · body · created_at   (상담 메모 · 상태 변경 이력)
categories      slug(pk: steel|residence|commercial|civil|floor) · label · sort_order
works           id · category_slug → categories · title · location · completed_on
                · cover_path · is_published · sort_order · created_at
work_images     id · work_id → works · path · width · height · sort_order
faqs            id · question · answer · sort_order · is_published
site_stats      key(pk: years|projects|…) · label · value · suffix · sort_order
rate_limits     (또는 Upstash 등 대안 — 빌더 판단) ip_hash · window_start · count
```

- 기존 `portfolio.js`의 5개 카테고리와 시공 사진 목록을 **시드 데이터**로 옮긴다.
- 문의 폼 필드는 기존 사이트와 같다: 성함 · 연락처 · 공사 분야 · 공사 지역 · 공사 내용 · 개인정보 동의 · 봇 체크.
- `source='public'`(공개 폼으로 들어온 문의)은 **7일 뒤 자동 삭제**한다. 시드 문의는 삭제 대상이 아니다.
- 시드 데이터에는 `source='seed'` 또는 동등한 표시를 두어, 초기화 작업이 무엇을 되돌릴지 구분한다.
- 스키마 변경은 전부 **Supabase CLI 마이그레이션 파일**로 관리한다.

### 5.3 권한 (RLS)

| 테이블 | 익명(방문자) | demo | staff | owner |
|---|---|---|---|---|
| works · work_images · faqs · site_stats · categories | 공개된 것만 읽기 | 읽기/쓰기 (삭제 불가) | 읽기/쓰기 | 읽기/쓰기/삭제 |
| inquiries | **직접 접근 불가** (접수는 API 경유) | **source=seed만** 읽기 · 상태 변경 · 메모 | 전체 읽기 · 상태 변경 · 메모 | 전체 + 삭제 |
| profiles | 불가 | 본인만 | 본인만 | 전체 · 역할 변경 |

- **데모 계정(role=demo)은 쓰기는 되지만 삭제는 안 된다.** README에 아이디/비밀번호를 공개한다. 삭제 버튼은 보이되 DB에서 막히고 안내 메시지가 뜬다 — "권한을 DB에서 강제했다"를 면접관이 직접 확인하는 장치.
- 데모 계정에는 **공개 폼으로 들어온 실제 문의가 보이지 않는다.** 미리 넣어 둔 가짜 문의만 보인다.
- **매일 밤 초기화**: 예약 작업이 데모용 데이터(시드 문의 · 메모 · 실적 · FAQ · 설정)를 시드 상태로 되돌리고, 데모 계정이 올린 Storage 파일을 지운다. 같은 작업이 7일 지난 공개 문의도 삭제한다. 이 작업은 무료 Supabase 프로젝트가 비활성으로 일시 정지되는 것도 막는다.
- **업로드 제한**: 파일당 용량 · 실적당 사진 수 · 데모 계정의 하루 업로드 수에 상한을 둔다(구체 값은 빌더 판단).
- 공개 문의 폼에 "포트폴리오 데모 사이트입니다. 실제 정보를 입력하지 마세요." 안내를 넣는다.
- 문의 접수는 서버에서 service role 키로 insert한다. 이 키는 문의 Route Handler와 초기화 작업 안에서만 쓴다.
- **사용자 · 역할 관리 화면은 없다.** 계정과 역할은 시드와 SQL로 관리한다. owner의 역할 변경 권한은 DB 정책에만 존재한다.

### 5.4 관리자 화면

- **대시보드**: 상태별 문의 수, 최근 7일 접수 추이, 최근 문의 5건
- **문의**: 목록(상태 · 분야 필터, 검색, 페이지네이션) → 상세(상태 변경, 담당자 지정, 메모 타임라인)
- **시공실적**: 목록(드래그 정렬은 선택), 등록/수정(사진 여러 장 업로드, 공개 여부), 삭제
- **FAQ · 사이트 설정**: 간단한 CRUD

### 5.5 이미지 처리

관리자가 원본을 올리면(Vercel 요청 크기 제한을 피하려고 브라우저 → Storage 서명 URL로 직접 업로드) 서버에서 최적화(webp, 큰 이미지 + 썸네일)해 Storage에 저장한다. 기존 `scripts/optimize-images.mjs`(sharp)의 규칙을 그대로 옮긴다. 공개 페이지는 `next/image`로 표시한다.

### 5.6 품질

- 테스트: 단위(Zod 스키마, 유틸) · RLS 정책 테스트(역할별 허용/거부) · E2E 핵심 흐름 2개(문의 접수 → 관리자에서 확인 / 실적 등록 → 공개 페이지 반영)
- CI: GitHub Actions에서 lint · 타입 체크 · 테스트
- README: 아키텍처 다이어그램, ERD, 권한 표, 데모 계정, 로컬 실행법(Supabase 로컬 + 시드), **트러블슈팅 2~3건**(실제로 겪은 것만 기록)

## 6. 사용자가 정한 것

- 포트폴리오용이다 (실제 운영 아님).
- 목표: Next.js + Supabase 스타트업.
- 접근 방식 A (Next.js 통합).
- 데모 계정은 쓰기 가능 · 삭제 불가, 매일 밤 초기화.
- 공개 폼 문의는 데모 계정에 보이지 않고 7일 뒤 자동 삭제, 폼에 데모 안내 문구.

## 7. 설계자가 정한 것 (사용자 확인 필요)

- 새 저장소 이름 `jayeon-platform`, 공개 저장소.
- 역할 3종(owner · staff · demo).
- 사용자 · 역할 관리 화면 없음 (시드 · SQL로 관리).
- 이미지는 Storage 서명 URL로 직접 업로드.
- 문의 접수만 Route Handler, 나머지 변경은 Server Actions.
- 단계: **1단계** 공개 사이트 이식 + DB 읽기 → **2단계** 문의 접수 API + 관리자 문의 관리 → **3단계** 시공실적 CMS + 이미지 처리 (완료) → **4단계** FAQ · 설정, 테스트 · CI 보강, README. 각 단계가 끝날 때마다 배포된 상태를 유지한다.

## 8. 빌더에게 맡기는 것

- 컴포넌트 구조, 상태 관리, UI 라이브러리 사용 여부(기존 SCSS 디자인 유지가 우선)
- 요청 횟수 제한 구현 방식(Postgres 테이블 vs 외부 KV)
- 테스트 도구 선택(Vitest/Playwright 등)
- 기존 GSAP · Swiper · Lenis 인터랙션을 클라이언트 컴포넌트로 옮기는 방법
