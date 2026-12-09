# 4단계 설계: FAQ · 사이트 설정(숫자) 관리

작성일: 2026-12-10 · 상위 설계: [`2026-12-07-jayeon-platform-design.md`](2026-12-07-jayeon-platform-design.md) §5.3–5.4 · 앞 단계: [`2026-12-09-stage3-works-cms-design.md`](2026-12-09-stage3-works-cms-design.md)

## 1. 의도

메인 화면의 숫자(현장 시공 경력 15년+ · 누적 시공 현장 500곳+ · 전문 시공 분야 5개 · 고객 재의뢰율 92%)와 `/contact/faq`의 FAQ는 지금 시드(`supabase/seed/stats.json`, `reseed_public_content`)로만 바뀐다. 관리자가 코드 수정 없이 고치고, 저장하면 공개 페이지에 바로 반영되게 한다.

이 단계로 jayeon-platform 로드맵(1~4단계)이 끝난다. 포트폴리오 관점의 목적은 3단계와 같다.

1. **저장하면 공개 페이지에 바로 반영**: 1단계에서 미리 붙여 둔 캐시 태그 `faqs` · `site-stats`(`TAGS.faqs` · `TAGS.siteStats`)를 Server Action의 `updateTag`로 갱신한다.
2. **권한과 데모 격리는 DB가 강제한다**: 3단계 시공실적의 데모 격리 방식(`is_demo`를 트리거가 채우고, 공개 읽기에서 RLS로 뺀다)을 FAQ와 숫자에도 그대로 적용한다.

## 2. 목표 · 비목표 · 반목표

**목표**
- `/admin/faqs`: FAQ 목록, 추가 · 수정 · 공개 여부 · 순서(↑ ↓) · 삭제
- `/admin/settings`: 메인 숫자 4개의 라벨 · 값 · 접미사 수정
- owner · staff가 저장하면 `/contact/faq`와 메인 화면에 즉시 반영
- 데모 계정도 두 화면을 직접 써 볼 수 있음. 데모의 변경은 공개 페이지에 나가지 않음
- 역할별 허용 · 거부를 로컬 Supabase 통합 테스트로 검증, 핵심 흐름은 E2E
- README · 아키텍처 표 · 로드맵을 "4단계 완료"로 갱신

**비목표**
- 숫자 항목의 추가 · 삭제 · 순서 변경. 메인 화면 배치가 키 4개(`career` · `projects` · `fields` · `rehire`)에 맞춰져 있다.
- FAQ 드래그 정렬, 서식 있는 답변(마크다운 · HTML). 답변은 지금처럼 일반 텍스트다.
- 분야(categories) 관리, 사용자 · 역할 관리 화면
- 4단계와 관계없는 테스트 · CI 전반 개편

**반목표 (기능은 돌아가도 이러면 실패)**
- **데모 계정이 바꾼 FAQ나 숫자가 공개 사이트에 보인다.** 잠깐이라도, 직접 쿼리로라도.
- 화면에서 버튼만 숨기고, 같은 로그인 토큰으로 PostgREST를 직접 부르면 권한을 우회할 수 있다.
- 공개 페이지가 관리자 기능 때문에 캐시를 잃고 매 요청 DB를 읽는다.
- 관리자 쓰기에 service role 키를 쓴다. 쓰기는 사용자 세션과 RLS로만 한다.

## 3. 사용자가 정한 것

- **데모는 전용 사본을 수정한다 (2026-12-10).** "데모는 읽기만" 또는 "실제 값을 고치고 밤에 되돌림"은 고르지 않았다. 후자는 3단계의 A안(데모 변경은 공개되지 않는다)과 충돌한다.
- **숫자의 데모 사본은 같은 테이블에 둔다 (2026-12-10).** `site_stats`에 `is_demo`를 추가하고 기본키를 `(key, is_demo)`로 바꾼다. 별도 테이블(`site_stats_demo`)이나 화면 미리보기만 하는 방식은 고르지 않았다. works · faqs와 같은 격리 방식이라 설명과 테스트 구조가 일관되고, 공개 조회 코드(`fetchSiteStats`)를 바꾸지 않아도 된다.
- 다음 기본 규칙을 제안했고 사용자가 이의 없이 진행을 승인했다.
  - 숫자: 라벨 · 값 · 접미사만 수정. 추가 · 삭제 없음.
  - FAQ: 추가 · 수정 · 공개 여부 · 순서 · 삭제. **삭제는 owner만**(데모는 데모 사본 안에서 자유롭게). staff 삭제는 DB가 막는다.
- **FAQ도 숫자처럼 완전히 분리한다 (2026-12-10, 설계 리뷰 후).** owner · staff는 실제 FAQ(`is_demo = false`)만 보고 고친다. 데모는 밤 초기화가 실제 FAQ를 복사해 만든 데모 사본(`is_demo = true`)만 보고, 순서 · 수정 · 삭제까지 자유롭게 써 본다. 한 목록에 섞으면 owner의 ↑↓가 데모 행과 자리를 바꾸고, 데모는 ↑↓마다 차단 안내만 보게 되기 때문이다. 대가: "데모가 시드 행을 고치려 하면 DB가 막는다" 시연은 FAQ에는 없다(시공실적에 이미 있다). staff 삭제 차단 시연은 남는다.
  - 데모 FAQ 행은 사본 포함 최대 20개.

## 4. 데이터 모델 변경 (새 마이그레이션)

### 4.1 `faqs`

| 칸 | 설명 |
|---|---|
| `is_demo boolean not null default false` | 데모 계정이 만든 FAQ. **`before insert` 트리거가 `current_app_role() = 'demo'`일 때 true로 채운다.** 클라이언트 값은 무시한다(works의 트리거와 같은 방식). |

- `is_seed` · `is_demo`는 `authenticated`가 쓸 수 없다(컬럼 권한). `authenticated`에 허용하는 컬럼: insert `question` · `answer` · `is_published`, update `question` · `answer` · `sort_order` · `is_published`.
- **새 FAQ는 맨 뒤에 붙는다.** 같은 `before insert` 트리거가 `sort_order`를 같은 구분(`is_demo`가 같은 행) 안의 최댓값 + 1로 채운다. 그래서 insert에는 `sort_order` 권한을 주지 않는다.
- 데모 한도: `demo_faq_allowed()` `security definer` 함수가 `is_demo` FAQ 수를 세서 20개 미만일 때 true(초기화 사본 7개 포함). RLS insert `with check`에서 부른다(3단계 `demo_work_allowed`와 같은 패턴).
- 마이그레이션 안에서 지금 있는 실제 FAQ를 복사해 데모 사본을 만든다(`is_demo = true`, `is_seed = false`, 순서 · 공개 여부 그대로). 이후에는 밤 초기화가 다시 만든다(§7).

### 4.2 `site_stats`

- `is_demo boolean not null default false` 추가, 기본키를 `(key)` → `(key, is_demo)`로 바꾼다.
- 마이그레이션 안에서 지금 있는 행(`is_demo = false`)을 복사해 데모 행 4개를 만든다. 이후에는 밤 초기화가 다시 만든다(§7).
- `authenticated`에 허용하는 컬럼: update `label` · `value` · `suffix`. insert · delete 권한은 없다.
- `value`는 지금처럼 `int`. 0 이상 check를 추가한다(빌더 판단: 음수는 화면 카운터를 깨뜨린다). 라벨은 줄바꿈(`\n`)을 그대로 쓴다. 메인 화면이 줄바꿈으로 두 줄을 만든다.
- `scripts/seed.ts`의 `site_stats` upsert는 기본키가 바뀌므로 `onConflict: "key,is_demo"`를 명시한다. 시드는 `is_demo = false` 행만 다룬다.

## 5. 권한 (RLS · 컬럼 권한)

| 동작 | 방문자(anon) | demo | staff | owner |
|---|---|---|---|---|
| faqs 읽기 | `is_published and not is_demo` | `is_demo = true`만 | `is_demo = false`만 | `is_demo = false`만 |
| faqs 추가 | ✗ | ✓ (자동 `is_demo = true`, 20개까지) | ✓ (`is_demo = false`) | ✓ (`is_demo = false`) |
| faqs 수정 | ✗ | `is_demo = true`인 것만 | `is_demo = false`인 것만 | `is_demo = false`인 것만 |
| faqs 삭제 | ✗ | `is_demo = true`인 것만 | **✗** | `is_demo = false`인 것만 |
| site_stats 읽기 | `not is_demo` | `is_demo = true`만 | `is_demo = false`만 | `is_demo = false`만 |
| site_stats 수정 | ✗ | `is_demo = true`인 것만 | `is_demo = false`인 것만 | `is_demo = false`인 것만 |
| site_stats 추가 · 삭제 | ✗ | ✗ | ✗ | ✗ |

- 지금의 공개 정책 `published faqs are public`(`is_published`)과 `site stats are public`(`true`)은 `anon, authenticated` 대상이다. 각각 `not is_demo` 조건을 더해 바꾸고, 관리자 읽기 정책을 따로 추가한다(정책은 OR로 합쳐진다). 공개 페이지는 쿠키 없는 anon 클라이언트로 읽으므로 데모 행을 볼 수 없다.
- owner · staff가 데모 숫자를 고치지 못하게 한 이유: 관리자 화면에서 실제 값과 데모 값이 섞이면 직원이 잘못된 행을 고칠 수 있다. 데모 사본은 데모 계정 전용이다.
- 역할 판단은 기존 `current_app_role()`을 쓴다.

## 6. 화면 · 서버 동작

### 6.1 메뉴

`AdminHeader`에 `FAQ` · `사이트 설정` 링크를 추가한다(시공실적 · 방문 예약 옆).

### 6.2 `/admin/faqs`

```
FAQ                                                     [+ FAQ 추가]
┌────┬───────────────────────────────┬──────┬──────────┬──────────┐
│순서│ 질문                           │ 공개 │ 구분      │          │
├────┼───────────────────────────────┼──────┼──────────┼──────────┤
│ ↑↓ │ 견적은 무료인가요?              │  ●   │ –        │ 수정 삭제 │
│ ↑↓ │ 공사 기간은 얼마나 걸리나요?     │  ○   │ –        │ 수정 삭제 │
└────┴───────────────────────────────┴──────┴──────────┴──────────┘
```

- 추가 · 수정은 같은 폼(질문 · 답변 · 공개 여부). 목록 안 펼침이든 별도 페이지든 빌더 판단.
- 목록은 역할에 맞는 구분만 보여준다(RLS가 이미 그렇게 거른다). owner · staff는 실제 FAQ, 데모는 데모 사본. 구분 칸은 없다.
- 순서 ↑ ↓ 는 **같은 구분 안의** 바로 위 · 아래 행과 `sort_order`를 바꾼다. 두 행을 한 번에 바꿔야 하므로 트랜잭션 하나로 처리하는 DB 함수(`security invoker`, 두 행 모두 RLS 수정 권한 필요)를 빌더가 만든다. 한 행이라도 수정이 거부되면 아무것도 바뀌지 않는다.
- staff가 삭제하면 RLS에 막혀 0행이 지워진다. 이때 "DB 권한으로 차단됨" 안내를 보여준다.
- 삭제는 두 번 눌러야 지워진다(3단계 실적 삭제와 같은 방식). staff에게도 버튼은 보이고 DB가 막는다(상위 설계 §5.3의 "버튼은 보이되 DB가 막는다").
- 데모 계정에는 "데모 계정의 FAQ와 숫자는 공개 사이트에 나가지 않고 매일 03:00(KST)에 되돌려집니다" 안내.

### 6.3 `/admin/settings`

```
사이트 설정 · 메인 숫자
┌──────────────────┬────────┬──────────┐
│ 라벨              │ 값      │ 접미사    │
├──────────────────┼────────┼──────────┤
│ 현장↵시공 경력     │ 15     │ 년+       │
│ 누적↵시공 현장     │ 500    │ 곳+       │
│ …                │        │          │
└──────────────────┴────────┴──────────┘
                                   [저장]
```

- RLS가 역할에 맞는 행만 돌려준다: demo면 데모 사본, 아니면 실제 숫자. 화면은 따로 거르지 않아도 된다.
- 4개 행을 한 번에 저장한다. 한 행이라도 실패하면 전부 실패해야 하므로(공개 화면에 반쯤 바뀐 숫자가 나가지 않게) 한 트랜잭션으로 저장한다. 방법(DB 함수 또는 행별 update를 묶는 RPC)은 빌더 판단.
- 라벨 줄바꿈은 textarea로 입력받는다.

### 6.4 검증 · 캐시

- Zod로 서버에서 검증한다. 질문 1–200자, 답변 1–2000자, 숫자 값 0–1,000,000 정수, 라벨 1–30자, 접미사 0–10자(빌더 판단 값, 지금 시드가 모두 들어감).
- owner · staff의 변경 Action은 `updateTag(TAGS.faqs)` 또는 `updateTag(TAGS.siteStats)`를 부른다. 데모의 변경은 공개 데이터에 영향이 없으므로 부르지 않는다.
- 공개 쿼리(`fetchFaqs` · `fetchSiteStats`)는 바꾸지 않는다. 데모 제외는 RLS가 한다.

## 7. 밤 초기화 (03:00 KST)

기존 `reset_demo_data`에 다음을 더한다.

- `delete from faqs where is_demo`, 이어서 실제 FAQ(`is_demo = false`)를 복사해 데모 사본을 다시 만든다.
- `delete from site_stats where is_demo`, 이어서 `is_demo = false` 행을 복사해 데모 행 4개를 다시 만든다. 그날 owner가 바꾼 실제 숫자가 다음 날 데모 사본의 출발점이 된다.

owner · staff가 만든 FAQ(`is_seed = false`, `is_demo = false`)와 실제 숫자는 초기화하지 않는다.

## 8. 테스트

- **통합(로컬 Supabase)**: §5 표의 허용 · 거부 전부. 특히
  - anon은 데모 FAQ · 데모 숫자를 못 읽음
  - 클라이언트가 보낸 `is_demo = false` · `is_seed`가 무시되거나 거부됨
  - demo는 시드 FAQ · 실제 숫자를 수정 못 함, staff는 FAQ 삭제 못 함, owner · staff는 데모 숫자를 수정 못 함
  - 누구도 `site_stats`에 추가 · 삭제 못 함
  - demo는 실제 FAQ를 읽지도 고치지도 못함, owner · staff는 데모 FAQ를 읽지도 고치지도 못함
  - 새 FAQ의 `sort_order`가 같은 구분의 맨 뒤로 채워지고, 클라이언트가 보낸 값은 거부됨
  - 데모 FAQ 21번째 추가 거부
  - 초기화 후 데모 FAQ가 없고 데모 숫자가 실제 숫자와 같음
  - 순서 바꾸기 함수가 권한 없는 행에서 아무것도 바꾸지 않음(트랜잭션)
- **단위**: Zod 스키마, 폼 컴포넌트의 오류 · 차단 안내 표시
- **E2E**: owner가 숫자를 바꾸면 메인 화면에, FAQ를 추가하면 `/contact/faq`에 나타남. demo가 바꾼 것은 공개 페이지에 없음. 테스트는 바꾼 값을 직접 되돌리고 만든 FAQ를 지운다.

## 9. 배포 순서

3단계 때 마이그레이션보다 병합을 먼저 해서 `/admin/works`가 잠깐 깨졌다. 이번에는:

1. `npx supabase db push --remote`로 새 마이그레이션을 먼저 적용(기존 코드는 새 칸을 몰라도 동작해야 한다: 공개 쿼리는 칸을 지정해 읽고, seed 스크립트는 병합 전에 돌리지 않는다)
2. PR 병합 → Vercel 배포
3. 초기화 워크플로 실행 → 데모 사본 확인
4. 라이브 확인(owner 경로는 사용자가 확인, demo 경로는 공개 데모 계정으로)
5. README · 프로필 README · Notion 갱신

## 10. 빌더에게 맡기는 것

- FAQ 폼을 목록 안에 펼칠지 별도 페이지로 둘지
- 순서 바꾸기 · 숫자 일괄 저장을 어떤 DB 함수로 만들지
- 검증 한도의 정확한 값(§6.4 기준)
- 대시보드에 FAQ · 설정 링크를 둘지
- owner 계정으로 "숫자 수정 → 메인 화면 반영" 데모 녹화를 `docs/media/`에 추가할지(3단계와 같은 방식이면 권장)
