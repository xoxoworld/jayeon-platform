# 3단계 시공실적 CMS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 관리자가 시공실적을 등록 · 수정 · 삭제하고 사진을 올리면 서버가 webp로 변환해 저장하고, owner · staff의 변경은 `updateTag`로 공개 `/portfolio`에 즉시 반영된다. 데모 계정의 실적과 사진은 공개되지 않는다.

**Architecture:** 권한은 Postgres(RLS · 컬럼 권한 · 트리거 · 한도 함수)와 Storage 정책이 강제한다. 브라우저는 원본을 서명 URL로 비공개 `uploads` 버킷에 직접 올리고, Server Action이 세션으로 원본을 받아 `sharp`로 변환한 뒤, service role을 가진 서버 전용 모듈 `lib/supabase/imageStore.ts`만 이미지 버킷에 쓴다. `work_images` 행은 세션 클라이언트로 넣어 RLS가 마지막으로 확인한다.

**Tech Stack:** Next.js 16 (App Router, `cacheComponents`, Server Actions, `updateTag`), Supabase (Postgres · RLS · Storage, `@supabase/ssr`, `@supabase/supabase-js`), sharp, Zod 4, Vitest (unit: jsdom, integration: 로컬 Supabase), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-stage3-works-cms-design.md`

**작업 브랜치:** `feat/works-cms` (설계 문서 커밋 33b7976 위에서 진행)

## Global Constraints

- 역할은 `owner` · `staff` · `demo`. DB에서는 `public.current_app_role()`로 읽는다.
- **데모의 실적 · 사진은 공개되지 않는다.** anon 읽기 정책은 `is_published and not is_demo`. 데모 사진은 비공개 버킷 `portfolio-demo`에만 저장한다.
- 데모는 `is_demo = true` 실적만 수정 · 삭제한다. 시드 실적은 읽기만 한다.
- 실적 삭제: owner 전체, demo는 자기 데모 실적만, staff는 불가.
- 한도(앱 상수와 SQL 값이 같아야 함): 데모 실적 **5개**, 실적당 사진 **10장**(모든 역할), 데모 업로드 **30장**(초기화 사이), 파일당 **10 MB**, 형식 `image/jpeg` · `image/png` · `image/webp`.
- 이미지 규칙: 큰 이미지는 긴 변 **1280px**(작으면 키우지 않음), 썸네일은 폭 **640px**(작으면 키우지 않음), 둘 다 webp, EXIF 회전 적용 · 메타데이터 제거, `limitInputPixels` **40,000,000**.
- 저장 경로: `works/<work_id>/<uuid>.webp`, 썸네일 `works/<work_id>/<uuid>_s.webp`. 버킷은 데모 실적이면 `portfolio-demo`, 아니면 `portfolio`.
- **service role은 두 모듈뿐**: `lib/supabase/admin.ts`(import는 `app/api/inquiries/route.ts`만), `lib/supabase/imageStore.ts`(import는 `app/admin/(panel)/works/actions.ts`, `app/admin/(panel)/works/photoActions.ts`만). `SUPABASE_SERVICE_ROLE_KEY` 문자열도 이 두 파일에만 나온다.
- 로그인한 사용자(`authenticated`)는 `portfolio` · `portfolio-demo` 버킷에 쓰기 · 수정 · 삭제 정책이 없다.
- owner · staff 실적이 바뀌면 `updateTag(TAGS.works)`, 데모 실적이면 부르지 않는다. 관리자 화면은 `revalidatePath("/admin/works", "layout")`.
- RLS로 막힌 수정 · 삭제는 0건 결과다. 행 수를 확인해 아래 문구를 보여준다.
- 밤 초기화 시각은 03:00 KST(기존 jayeon reset 작업).
- 화면 문구(정확히 이대로):

| 상황 | 문구 |
|---|---|
| 데모가 시드 · 남의 실적 수정 | `데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)` |
| staff가 실적 삭제 | `삭제 권한이 없습니다 (DB 권한으로 차단됨)` |
| 데모가 시드 실적 삭제 | `데모 계정은 직접 만든 실적만 삭제할 수 있습니다 (DB 권한으로 차단됨)` |
| 데모 실적 5개 초과 | `데모 실적은 5개까지 만들 수 있습니다. 매일 03:00에 초기화됩니다.` |
| 실적당 사진 10장 초과 | `실적당 사진은 10장까지입니다.` |
| 데모 업로드 30장 초과 | `데모 계정의 업로드 한도(30장)에 도달했습니다. 매일 03:00에 초기화됩니다.` |
| 파일 크기 · 형식 위반 | `10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다.` |
| 이미지 디코드 실패 · 너무 큼 | `이미지를 읽을 수 없습니다. 다른 파일을 올려 주세요.` |
| 데모 배너(실적 화면) | `데모 계정의 실적과 사진은 공개 사이트에 나가지 않고 매일 03:00(KST)에 지워집니다.` |

## Review Focus

1. **사진 없는 공개 실적**: 실적을 먼저 저장하고 사진은 나중에 올리므로, 사진이 0장인 공개 실적이 생긴다. 사람들은 공개 페이지에 빈 카드가 나오지 않기를 기대한다. → 새 실적의 공개 여부 기본값은 꺼짐(Task 9), `fetchWorks`는 사진 없는 실적을 빼고 돌려준다(Task 6 테스트 `drops works without images`).
2. **아이폰 HEIC 사진**: 브라우저가 `image/heic`으로 보내면 업로드 전에 형식 오류 문구를 보여야 한다. 서버도 같은 규칙으로 거절한다. → Task 6 `uploadRequestSchema rejects image/heic`, Task 8 `requestUpload rejects heic`.
3. **형식을 속인 파일**: `.jpg` 이름에 `image/jpeg` 타입이지만 내용이 이미지가 아니면, 변환 단계에서 거절하고 원본을 지워야 한다. → Task 4 `rejects non-image bytes`, Task 8 `processUpload deletes the original when the image is rejected`.
4. **마지막 사진 삭제와 대표 사진**: 대표(첫 번째) 사진을 지우면 다음 사진이 대표가 되고, 공개 페이지에는 깨진 표지가 없어야 한다. → Task 3에서 시드 `cover_path`를 null로 바꾸고, Task 8 `deleteImage removes files only for rows actually deleted`에서 확인한다.
5. **세션 만료 중 업로드**: 업로드 도중 로그인이 끊기면 Action은 로그인 화면으로 보내고, 업로더는 그 사진을 실패로 표시한다. 다른 사진은 계속 처리한다. → Task 9 `WorkPhotos marks a failed file and continues with the next`.

---

## File Structure

| 파일 | 책임 |
|---|---|
| `supabase/migrations/20261211000001_works_cms.sql` | works · work_images 열, 트리거, 한도 함수, 컬럼 권한, RLS |
| `supabase/migrations/20261211000002_works_storage.sql` | 버킷 `uploads` · `portfolio-demo`, storage.objects 정책 |
| `supabase/migrations/20261211000003_seed_cover_null.sql` | 시드 `cover_path` null, `reseed_public_content` 갱신 |
| `supabase/migrations/20261211000004_reset_works.sql` | `reset_demo_data`에 데모 실적 · 업로드 기록 정리 추가 |
| `lib/works/limits.ts` | 한도 상수, 허용 형식, 이미지 크기 상수 |
| `lib/works/image.ts` | `processImage` (sharp) |
| `lib/works/schema.ts` | 실적 입력 · 업로드 요청 Zod 스키마 |
| `lib/supabase/imageStore.ts` | service role로 변환 파일 저장 · 삭제 (두 함수만) |
| `lib/admin/works.ts` | 관리자 목록 · 상세 조회, 사진 URL(공개 · 서명) |
| `app/admin/(panel)/works/actions.ts` | 실적 생성 · 수정 · 삭제 |
| `app/admin/(panel)/works/photoActions.ts` | 업로드 요청 · 처리, 사진 순서 · 삭제 |
| `app/admin/(panel)/works/page.tsx`, `new/page.tsx`, `[id]/page.tsx` | 관리자 화면 |
| `components/admin/WorkTable.tsx`, `WorkForm.tsx`, `WorkPhotos.tsx`, `DeleteWorkButton.tsx` | UI |
| `scripts/reset.ts`, `scripts/seed.ts`, `lib/seed/mapWorks.ts`, `lib/data/queries.ts` | 정리 · 시드 · 공개 쿼리 수정 |

---

### Task 1: DB — 실적 · 사진 권한 (RLS · 컬럼 권한 · 트리거 · 한도)

**Files:**
- Create: `supabase/migrations/20261211000001_works_cms.sql`
- Test: `tests/integration/rls-works.test.ts`

**Interfaces:**
- Produces (DB):
  - `works.is_demo boolean not null default false`, `works.created_by uuid references profiles(id) on delete set null`
  - `work_images.storage_bucket text not null default 'portfolio' check (storage_bucket in ('portfolio','portfolio-demo'))`
  - `public.demo_uploads (id bigint identity pk, created_at timestamptz not null default now())`: RLS 켬, `authenticated`에 권한 없음
  - 트리거 `works_set_owner` (before insert): `new.is_demo := coalesce(current_app_role() = 'demo', false)`, `new.created_by := auth.uid()`. 클라이언트 값은 덮어씀
  - 트리거 `work_images_log_demo_upload` (after insert, security definer): `current_app_role() = 'demo'`면 `demo_uploads`에 한 행
  - `public.can_edit_work(p_work_id bigint) returns boolean`: owner · staff → true, demo → 해당 실적의 `is_demo`, 그 밖 → false
  - `public.demo_work_allowed() returns boolean`: demo가 아니면 true, demo면 `count(is_demo works) < 5`
  - `public.work_image_allowed(p_work_id bigint) returns boolean`: 그 실적의 사진 `< 10`, 그리고 demo면 `count(demo_uploads) < 30`
  - 함수 셋 모두 `security definer`, `set search_path = ''`, `authenticated` · `service_role`에만 execute (2단계 `demo_note_allowed`와 같은 방식)
- 컬럼 권한(`authenticated`):
  - works: `select`; `insert (category_slug, title, location, completed_on, is_published, sort_order)`; `update (같은 열)`; `delete`
  - work_images: `select`; `insert (work_id, path, thumb_path, width, height, sort_order, storage_bucket)`; `update (sort_order)`; `delete`
- 정책
  - 기존 `published works are public`을 `is_published and not is_demo`로 다시 만들고, `images of published works are public`도 같은 조건으로 다시 만든다
  - 관리자 select(`current_app_role() is not null`)
  - works insert: `with check (current_app_role() is not null and demo_work_allowed())`
  - works update: `using / with check (can_edit_work(id))`
  - works delete: `current_app_role() = 'owner' or (current_app_role() = 'demo' and is_demo)`
  - work_images insert의 `with check`:
    - `can_edit_work(work_id) and work_image_allowed(work_id)`
    - `path like 'works/' || work_id || '/%'`, `thumb_path`도 같은 조건
    - `storage_bucket = case when (select is_demo from works where id = work_id) then 'portfolio-demo' else 'portfolio' end`
  - work_images update · delete: `can_edit_work(work_id)`

- [ ] **Step 1: 실패하는 통합 테스트 작성** — `tests/integration/rls-works.test.ts`. `rls-inquiries.test.ts`처럼 `createTestUser`로 owner · staff · demo · nobody를 만들고, 시드 실적 1건(service role, `is_seed: true`, 제목 `${FIXTURE_PREFIX}…`)을 준비한다. 테스트:
  - `anon does not see demo works even when published`: demo가 `is_published: true`로 insert → anon select 0건
  - `client-sent is_demo is ignored`: demo insert에 `is_demo: false`를 넣으면 권한 오류(컬럼 권한); `is_demo` 없이 넣으면 행의 `is_demo === true`, `created_by === demo.id`
  - `owner work is_demo is false`
  - `demo cannot update or delete a seed work`: update · delete `.select()` 결과 `[]`
  - `staff cannot delete a work`: `[]`, owner는 1건
  - `demo can update and delete its own work`
  - `demo is limited to 5 works`: 6번째 insert의 `error.code === "42501"`
  - `images per work are limited to 10`: owner로 `works/<id>/<n>.webp` 10건 성공, 11번째 `42501`
  - `demo uploads are limited to 30 between resets`: 데모 실적 5개에 걸쳐 30건 성공 후 31번째 `42501` (각 실적 10장 한도 안에서). 끝나면 service role로 `demo_uploads` 정리
  - `image path must live under its own work`: `path: "works/999999/x.webp"` → `42501`
  - `demo image must use portfolio-demo bucket`: 데모 실적에 `storage_bucket: "portfolio"` → `42501`
  - `nobody (no profile) cannot insert works`
  - `afterAll`에서 FIXTURE 행과 사용자를 지운다.
- [ ] **Step 2: 실행해서 실패 확인** — `npx supabase start` 상태에서 `npm run test:int -- rls-works`. 기대: 열이 없다는 오류로 FAIL
- [ ] **Step 3: 마이그레이션 작성** — 위 Interfaces 그대로. `revoke all on works, work_images from authenticated` 후 위 컬럼 권한을 `grant`한다. 1단계의 `revoke` 후 `grant` 방식이다. `service_role` 권한은 유지하고, `demo_uploads`에는 `grant all … to service_role`
- [ ] **Step 4: 적용 후 통과 확인** — `npx supabase db reset` → `npm run seed:local` → `npm run test:int`. 기대: 새 테스트와 기존 `rls-public` · `seed` · `data` 테스트 모두 PASS
- [ ] **Step 5: 커밋** — `feat(db): Add works CMS permissions, demo isolation and quotas`

### Task 2: Storage — 버킷과 정책

**Files:**
- Create: `supabase/migrations/20261211000002_works_storage.sql`
- Test: `tests/integration/storage-works.test.ts`

**Interfaces:**
- Produces:
  - 버킷 `uploads`: `public false`, `file_size_limit 10485760`, `allowed_mime_types {image/jpeg,image/png,image/webp}`
  - 버킷 `portfolio-demo`: `public false`
  - `storage.objects` 정책
    - `uploads`: `current_app_role() is not null and (storage.foldername(name))[1] = auth.uid()::text`일 때 insert · select · delete
    - `portfolio-demo`: `current_app_role() is not null`이면 select
    - `portfolio` · `portfolio-demo`: `authenticated`의 insert · update · delete 정책 **없음**

- [ ] **Step 1: 실패하는 통합 테스트 작성**
  - `admin can upload to own uploads folder`: owner가 `uploads/<owner.id>/a.jpg` 업로드 성공. `createSignedUploadUrl` → `uploadToSignedUrl`도 성공
  - `cannot read another user's upload`: demo가 owner 폴더 파일 download → error
  - `uploads rejects non-image mime and >10MB`
  - `no role can write portfolio or portfolio-demo with a session`: owner · staff · demo가 각 버킷에 upload → error
  - `admins can create signed urls for portfolio-demo; anon cannot`: service role로 파일 하나를 넣고 확인
  - 정리: service role로 테스트 파일 삭제
- [ ] **Step 2: 실패 확인** — `npm run test:int -- storage-works`. 기대: 버킷이 없어 FAIL
- [ ] **Step 3: 마이그레이션 작성** — `insert into storage.buckets … on conflict (id) do update set …`
- [ ] **Step 4: 통과 확인** — `npx supabase db reset && npm run seed:local && npm run test:int`. 기대: 모두 PASS
- [ ] **Step 5: 커밋** — `feat(db): Add private uploads and demo buckets with storage policies`

### Task 3: 시드 대표 사진 경로 비우기

**Files:**
- Create: `supabase/migrations/20261211000003_seed_cover_null.sql`
- Modify: `lib/seed/mapWorks.ts` (`cover_path: null`, 타입 `string | null`), `tests/unit/mapWorks.test.ts`
- Test: `tests/integration/seed.test.ts` (기존 파일에 추가)

**Interfaces:**
- Produces: `reseed_public_content`는 시드 `cover_path`를 null로 넣는다. 기존 시드 행에는 `update works set cover_path = null where is_seed`.

- [ ] **Step 1: 테스트 수정 · 추가**
  - `mapWorks.test.ts`: 모든 row의 `cover_path`가 `null`
  - `seed.test.ts`: `seeded works have null cover_path and one image each`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- mapWorks`. 기대: FAIL
- [ ] **Step 3: 구현** — `mapWorks.ts`를 고치고, 마이그레이션에서 `create or replace function reseed_public_content`. 본문은 `cover_path` 대신 `null`을 넣는 것만 다르다. 이어서 `update`
- [ ] **Step 4: 통과 확인** — `npm run test:unit && npx supabase db reset && npm run seed:local && npm run test:int`. 기대: PASS. `npm run build && npm run test:e2e -- portfolio`도 PASS여야 한다(표지가 첫 사진으로 대체되는지 확인)
- [ ] **Step 5: 커밋** — `refactor(seed): Use the first image as the cover for seed works`

### Task 4: 이미지 변환 함수

**Files:**
- Create: `lib/works/limits.ts`, `lib/works/image.ts`
- Modify: `package.json` (`sharp`를 devDependencies에서 dependencies로 이동, 같은 버전)
- Test: `tests/unit/workImage.test.ts` (첫 줄 `// @vitest-environment node`)

**Interfaces:**
- Produces:
  - `lib/works/limits.ts`: `DEMO_MAX_WORKS = 5`, `MAX_IMAGES_PER_WORK = 10`, `DEMO_MAX_UPLOADS = 30`, `MAX_UPLOAD_BYTES = 10 * 1024 * 1024`, `ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const`, `LARGE_LONG_EDGE = 1280`, `THUMB_WIDTH = 640`, `MAX_INPUT_PIXELS = 40_000_000`
  - `lib/works/image.ts` (`import "server-only"`)
    - `export class ImageRejected extends Error {}`
    - `export type ProcessedImage = { large: { data: Buffer; width: number; height: number }; thumb: { data: Buffer; width: number; height: number } }`
    - `export async function processImage(input: Buffer): Promise<ProcessedImage>`
    - 디코드 실패, 픽셀 한도 초과, 형식이 jpeg · png · webp가 아니면 `ImageRejected`를 던진다

- [ ] **Step 1: 실패하는 테스트 작성** — 입력은 테스트 안에서 `sharp({ create: … })`로 만든다.
  - `landscape 4000x3000 jpeg → large 1280x960 webp, thumb 640x480 webp`
  - `portrait 3000x4000 → large 960x1280, thumb 640x853`
  - `small 800x600 is not enlarged → large 800x600, thumb 640x480`
  - `tiny 300x200 → large 300x200, thumb 300x200`
  - `applies EXIF orientation`: `withMetadata({ orientation: 6 })`인 4000x3000 → large 960x1280
  - `strips metadata`: 결과 `metadata().exif`가 undefined
  - `rejects non-image bytes`: `Buffer.from("not an image")` → `ImageRejected`
  - `rejects gif`: `sharp({create}).gif()` → `ImageRejected`
  - `rejects over MAX_INPUT_PIXELS`: 8000x6000 png → `ImageRejected`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- workImage`. 기대: 모듈이 없어 FAIL
- [ ] **Step 3: 구현** — `sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })`
  - `metadata()`로 형식을 확인한다
  - `.rotate()`로 EXIF 회전을 적용한다
  - 큰 이미지: `resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })`
  - 썸네일: `resize({ width: 640, withoutEnlargement: true })`
  - `.webp({ quality })` 품질은 빌더가 정한다(시드와 비슷하게 80 근처)
  - 결과 크기는 `toBuffer({ resolveWithObject: true })`의 `info`에서 읽는다
  - sharp 오류는 `ImageRejected`로 감싼다
- [ ] **Step 4: 통과 확인** — `npm run test:unit -- workImage`. 기대: PASS
- [ ] **Step 5: 커밋** — `feat(works): Add server-side image processing to webp`

### Task 5: 서버 전용 이미지 저장 모듈과 격리 테스트

**Files:**
- Create: `lib/supabase/imageStore.ts`
- Modify: `tests/unit/serviceRoleIsolation.test.ts`
- Test: `tests/integration/image-store.test.ts`

**Interfaces:**
- Consumes: `ProcessedImage` (Task 4)
- Produces (`import "server-only"`, service role 클라이언트는 `admin.ts`와 같은 방식으로 이 파일 안에서 만든다)
  - `export type WorkBucket = "portfolio" | "portfolio-demo"`
  - `export async function storeWorkImage(bucket: WorkBucket, workId: number, image: ProcessedImage): Promise<{ path: string; thumbPath: string }>`
    - 경로는 `works/${workId}/${crypto.randomUUID()}.webp`와 `_s.webp`, `contentType: "image/webp"`
    - 두 번째 업로드가 실패하면 첫 파일을 지우고 throw
  - `export async function removeWorkImageFiles(bucket: WorkBucket, paths: string[]): Promise<void>`
    - 빈 배열이면 아무것도 하지 않는다
    - 실패는 `console.error`만 남기고 throw하지 않는다. 남은 파일은 밤 정리가 지운다
- 파일 머리 주석에 "이 모듈만 이미지 버킷에 쓴다. 권한 확인은 호출하는 Action이 세션과 RLS로 먼저 한다. import 위치는 serviceRoleIsolation.test.ts가 강제한다"를 적는다.

- [ ] **Step 1: 테스트 작성 · 수정**
  - `serviceRoleIsolation.test.ts`
    - 기존 `admin` 검사를 유지한다
    - `only works actions import lib/supabase/imageStore`: importers가 `["app/admin/(panel)/works/actions.ts", "app/admin/(panel)/works/photoActions.ts"]`. 이 파일들은 Task 7 · 8에서 생기므로, 정렬된 목록이 이 두 파일의 부분집합인지 확인하는 방식으로 쓴다(Task 8이 끝나면 같음)
    - `SUPABASE_SERVICE_ROLE_KEY` 검사를 `["lib/supabase/admin.ts", "lib/supabase/imageStore.ts"]`로 바꾼다
  - `image-store.test.ts`
    - `stores large and thumb under works/<id>/ and they are publicly readable in portfolio`
    - `removeWorkImageFiles deletes both`
    - `portfolio-demo files are not publicly readable`: anon `getPublicUrl`로 fetch하면 200이 아니어야 한다
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- serviceRoleIsolation && npm run test:int -- image-store`. 기대: FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령. 기대: PASS
- [ ] **Step 5: 커밋** — `feat(works): Add server-only image store with isolation test`

### Task 6: 입력 스키마, 관리자 조회, 공개 쿼리의 사진 없는 실적 제외

**Files:**
- Create: `lib/works/schema.ts`, `lib/admin/works.ts`
- Modify: `lib/data/queries.ts` (`fetchWorks`)
- Test: `tests/unit/workSchema.test.ts`, `tests/unit/adminWorks.test.ts`, `tests/integration/data.test.ts` (추가)

**Interfaces:**
- Produces
  - `lib/works/schema.ts`
    - `workInputSchema`
      - `title`: trim, 1–80자. 빈 값이면 `"제목을 입력해 주세요."`
      - `category_slug`: 1자 이상 문자열
      - `location`: trim, 최대 80자, 빈 값은 null
      - `completed_on`: `YYYY-MM-DD` 또는 빈 값(null)
      - `is_published`: 체크박스 `"on"` → true, 없으면 false
      - `sort_order`: 정수 0–9999, 빈 값은 0
    - `export function parseWorkForm(fd: FormData)` → `workInputSchema.safeParse(...)`
    - `uploadRequestSchema`: `{ size: number ≤ MAX_UPLOAD_BYTES, >0; type: ALLOWED_UPLOAD_TYPES }`. 실패 메시지는 `"10 MB 이하의 JPG · PNG · WebP 파일만 올릴 수 있습니다."`
    - `export type WorkInput = z.infer<typeof workInputSchema>`
  - `lib/admin/works.ts`
    - `export type AdminWork = { id: number; title: string | null; categorySlug: string; categoryLabel: string; location: string | null; completedOn: string | null; isPublished: boolean; isDemo: boolean; isSeed: boolean; sortOrder: number; thumbUrl: string | null }`
    - `export type AdminWorkImage = { id: number; url: string; thumbUrl: string; sortOrder: number; bucket: "portfolio" | "portfolio-demo" }`
    - `export async function listAdminWorks(supabase: SupabaseClient, opts: { category?: string }): Promise<AdminWork[]>`
      - `is_demo desc, sort_order, id desc` 순서
      - 썸네일은 첫 사진(정렬 순서 기준)
    - `export async function getAdminWork(supabase: SupabaseClient, id: number): Promise<(AdminWork & { images: AdminWorkImage[] }) | null>`
    - URL: `portfolio`는 `getPublicUrl`, `portfolio-demo`는 `createSignedUrls(paths, 3600)`. 목록에서는 한 번에 발급한다
  - `fetchWorks`: 사진이 0장인 실적은 결과에서 뺀다

- [ ] **Step 1: 실패하는 테스트 작성**
  - `workSchema.test.ts`
    - `requires a title`
    - `trims and caps title at 80`
    - `checkbox maps to is_published`
    - `empty optional fields become null`
    - `rejects sort_order 10000`
    - `uploadRequestSchema rejects image/heic` (메시지 문구 일치)
    - `uploadRequestSchema rejects 10 MB + 1 byte`
    - `accepts image/png 1 MB`
  - `adminWorks.test.ts`: `inquiryActions.test.ts`의 가짜 클라이언트 방식에 storage 가짜(`getPublicUrl`, `createSignedUrls`)를 더한다
    - `uses public urls for portfolio and signed urls for portfolio-demo`
    - `thumbUrl is the first image by sort_order`
    - `returns null for a missing work`
  - `data.test.ts`: `drops works without images` (service role로 사진 없는 공개 실적 하나를 넣고 `fetchWorks(anonClient())`에 없는지 확인. 정리 포함)
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- workSchema adminWorks && npm run test:int -- data`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령. 기대: PASS
- [ ] **Step 5: 커밋** — `feat(works): Add work schemas, admin queries; hide photo-less works publicly`

### Task 7: 실적 생성 · 수정 · 삭제 Action

**Files:**
- Create: `app/admin/(panel)/works/actions.ts`
- Test: `tests/unit/workActions.test.ts`

**Interfaces:**
- Consumes: `requireAdmin` (`lib/auth/admin`), `parseWorkForm` (Task 6), `removeWorkImageFiles` (Task 5), `TAGS` (`lib/data/types`)
- Produces (`"use server"`)
  - `export type WorkFormState = { ok: false; message: string; fields?: Record<string, string> } | null`
  - `export async function createWork(_prev: WorkFormState, formData: FormData): Promise<WorkFormState>`: insert → `.select("id, is_demo").single()`. 성공하면 owner · staff는 `updateTag(TAGS.works)`, 이어서 `revalidatePath("/admin/works", "layout")`, `redirect(\`/admin/works/${id}\`)`. demo가 `42501`이면 데모 실적 5개 문구
  - `export async function updateWork(id: number, _prev: WorkFormState, formData: FormData): Promise<WorkFormState>`: update → `.select("id, is_demo")`. 0건이면 demo는 "직접 만든 실적만 수정" 문구, 그 밖은 `"수정할 수 없는 실적입니다."`. 성공하면 `{ ok: true }` 대신 `null`을 돌려준다. 화면은 "저장됨"을 보여준다(빌더 판단)
  - `export async function deleteWork(id: number, _formData: FormData): Promise<{ ok: false; message: string } | never>`
    - 먼저 세션으로 그 실적의 사진 `path, thumb_path, storage_bucket`과 `is_demo`를 읽는다
    - `delete().eq("id", id).select("id")`. 0건이면 역할별 문구(staff · demo · 그 밖 `"이미 삭제되었거나 없는 실적입니다."`)
    - 성공하면 `removeWorkImageFiles`를 버킷별로 부른다 → 데모가 아니면 `updateTag` → `redirect("/admin/works")`

- [ ] **Step 1: 실패하는 테스트 작성** — `inquiryActions.test.ts`처럼 `requireAdmin` · `next/cache`(`updateTag`, `revalidatePath`) · `next/navigation` · `@/lib/supabase/imageStore`를 mock한다.
  - `createWork validates input before touching the DB` (제목 없음 → fields.title, DB 호출 없음)
  - `owner createWork calls updateTag(works) and redirects to the edit page`
  - `demo createWork does not call updateTag`
  - `demo createWork over quota shows the 5-work message` (error code `42501`)
  - `demo updateWork on a seed work shows the DB-blocked message` (빈 data)
  - `staff deleteWork shows 삭제 권한이 없습니다 (DB 권한으로 차단됨) and removes no files`
  - `owner deleteWork removes files of the deleted work per bucket, then updateTag and redirect`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- workActions`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm run test:unit`. 기대: 전체 PASS. 격리 테스트도 PASS(부분집합)
- [ ] **Step 5: 커밋** — `feat(works): Add create, update and delete actions`

### Task 8: 사진 업로드 · 처리 · 순서 · 삭제 Action

**Files:**
- Create: `app/admin/(panel)/works/photoActions.ts`
- Test: `tests/unit/photoActions.test.ts`

**Interfaces:**
- Consumes: `uploadRequestSchema` (Task 6), `processImage` · `ImageRejected` (Task 4), `storeWorkImage` · `removeWorkImageFiles` · `WorkBucket` (Task 5), `AdminWorkImage` (Task 6)
- Produces (`"use server"`)
  - `export type PhotoResult<T = object> = ({ ok: true } & T) | { ok: false; message: string }`
  - `export async function requestUpload(workId: number, meta: { size: number; type: string }): Promise<PhotoResult<{ path: string; token: string }>>`
    - 스키마를 검사한다
    - 세션으로 실적을 읽어 수정할 수 있는지 확인한다(`can_edit_work`는 RLS가 다시 확인)
    - 사진 수 10장, 데모면 업로드 수를 미리 확인해 문구를 돌려준다. DB가 최종으로 다시 확인한다
    - `supabase.storage.from("uploads").createSignedUploadUrl(\`${profile.id}/${uuid}\`)`
  - `export async function processUpload(workId: number, path: string): Promise<PhotoResult<{ image: AdminWorkImage }>>`
    - `path`가 `${profile.id}/`로 시작하지 않으면 거절한다
    - 세션으로 원본을 download → `processImage` → 버킷을 고른다(`is_demo`) → `storeWorkImage`
    - 세션으로 `work_images` insert(`sort_order` = 현재 최대 + 1, `width/height` = large). insert가 실패하면 `removeWorkImageFiles`를 부르고, `42501`이면 한도 문구를 돌려준다
    - 성공 · 실패와 관계없이 원본은 `finally`에서 세션으로 지운다
    - 데모가 아니면 `updateTag(TAGS.works)`
  - `export async function moveImage(imageId: number, to: "up" | "down" | "first"): Promise<PhotoResult>`: 그 실적의 사진을 새 순서로 정렬하고, `sort_order`를 0..n으로 다시 매긴다(`update` 여러 번). 0건이면 차단 문구
  - `export async function deleteImage(imageId: number): Promise<PhotoResult>`: `delete().eq("id", imageId).select("path, thumb_path, storage_bucket, work_id")`. 반환된 행이 있을 때만 파일을 지우고 `updateTag`(데모가 아니면)
- `app/admin/(panel)/works/[id]/page.tsx`에 `export const maxDuration = 60`을 둔다(Task 9에서 파일 생성)

- [ ] **Step 1: 실패하는 테스트 작성** — Task 7과 같은 mock에 `@/lib/works/image`를 더한다.
  - `requestUpload rejects heic` (문구 일치, storage 호출 없음)
  - `requestUpload returns a signed path under the user's folder`
  - `processUpload rejects a path outside the user's folder`
  - `processUpload deletes the original when the image is rejected` (`ImageRejected` → `이미지를 읽을 수 없습니다…`, `uploads.remove` 호출)
  - `processUpload stores demo images in portfolio-demo and skips updateTag`
  - `processUpload removes stored files when the insert is refused (42501 → 실적당 사진 문구)`
  - `deleteImage removes files only for rows actually deleted` (빈 data → `removeWorkImageFiles` 호출 없음)
  - `moveImage first renumbers sort_order starting at 0`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- photoActions`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm run test:unit`. 기대: 전체 PASS. 이제 격리 테스트의 importers가 정확히 두 파일이므로 Task 5의 부분집합 조건을 `toEqual`로 바꾼다
- [ ] **Step 5: 커밋** — `feat(works): Add photo upload, processing, ordering and delete actions`

### Task 9: 관리자 화면

**Files:**
- Create: `app/admin/(panel)/works/page.tsx`, `app/admin/(panel)/works/new/page.tsx`, `app/admin/(panel)/works/[id]/page.tsx`, `components/admin/WorkTable.tsx`, `components/admin/WorkForm.tsx`, `components/admin/WorkPhotos.tsx`, `components/admin/DeleteWorkButton.tsx`
- Modify: `components/admin/AdminHeader.tsx` (메뉴에 `<Link href="/admin/works">시공실적</Link>`, "문의" 다음), 관리자 SCSS(기존 `admin-*` 클래스 재사용)
- Test: `tests/unit/WorkPhotos.test.tsx`, `tests/unit/WorkForm.test.tsx`

**Interfaces:**
- Consumes: Task 6 · 7 · 8의 함수와 타입, 카테고리는 `getCategories()` (`lib/data`)
- Produces
  - `WorkTable({ works }: { works: AdminWork[] })`: 열은 썸네일, 제목, 분야, 공개(`공개` · `비공개` · `데모 전용`), 순서. 제목은 `/admin/works/[id]` 링크
  - `WorkForm({ categories, work?, action })`: `useActionState`. `work`가 없으면 `is_published` 체크박스 기본값은 **꺼짐**
  - `WorkPhotos({ workId, images, disabled })` (client)
    - 파일 여러 개를 고르면 `uploadRequestSchema`로 미리 거른다
    - 그다음 **한 장씩 순서대로** `requestUpload` → 브라우저 Supabase 클라이언트(`createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)`)로 `storage.from("uploads").uploadToSignedUrl(path, token, file)` → `processUpload`
    - 사진마다 상태를 보여준다(`올리는 중` · `처리 중` · `완료` · 실패 메시지)
    - 사진 카드에는 `↑` · `↓` · `대표로` · `삭제` 버튼
    - `disabled`는 데모가 시드 실적을 볼 때 true. 그래도 버튼은 보이고 DB가 막는다(2단계 방식). 이 prop은 업로더 입력만 끈다
  - `DeleteWorkButton`: 2단계 `CancelVisitButton`처럼 두 번 눌러야 지운다
  - `works/page.tsx`: `requireAdmin` → `?cat=` 필터 → `listAdminWorks`. 데모면 Global Constraints의 데모 배너 문구를 보여준다
  - `[id]/page.tsx`: `getAdminWork`가 null이면 `notFound()`. `export const maxDuration = 60`. 페이지 안에서 `await connection()`(README의 `Date.now()` 트러블슈팅과 같은 이유)

- [ ] **Step 1: 실패하는 컴포넌트 테스트 작성** — Action은 `vi.mock`, Supabase 브라우저 클라이언트도 mock한다.
  - `WorkPhotos rejects heic before calling requestUpload`
  - `WorkPhotos uploads files one by one and shows 완료`
  - `WorkPhotos marks a failed file and continues with the next` (첫 `processUpload`가 `{ ok: false, message }`, 두 번째는 성공)
  - `WorkForm new work has 공개 unchecked`
  - `WorkForm shows field errors from the action state`
- [ ] **Step 2: 실패 확인** — `npm run test:unit -- WorkPhotos WorkForm`
- [ ] **Step 3: 구현** — 페이지 · 컴포넌트 · 메뉴
- [ ] **Step 4: 통과 확인** — `npm run lint && npm run typecheck && npm run test:unit && npm run build`. 기대: 모두 성공. 빌드 로그에 `/admin/works` 관련 프리렌더 오류가 없어야 한다
- [ ] **Step 5: 커밋** — `feat(admin): Add works management screens and photo uploader`

### Task 10: 밤 초기화 · 시드 정리

**Files:**
- Create: `supabase/migrations/20261211000004_reset_works.sql`
- Modify: `scripts/reset.ts`, `scripts/seed.ts`, `lib/seed/fixtures.ts`
- Test: `tests/integration/reset.test.ts` (추가)

**Interfaces:**
- Produces
  - `reset_demo_data`(시그니처 그대로)를 `create or replace`한다. 기존 본문에 `delete from works where is_demo`와 `delete from demo_uploads`를 더한다
  - `scripts/reset.ts`: `export async function cleanupStorage(client: SupabaseClient, now = new Date()): Promise<{ demo: number; uploads: number; orphans: number }>`
    - `portfolio-demo`의 `works/` 아래 전부 삭제
    - `uploads`에서 `created_at`이 24시간 지난 파일 삭제(사용자 폴더마다 list)
    - `portfolio`의 `works/<id>/` 폴더 중 그 id의 실적이 DB에 없으면 삭제(시드 파일 `works/<legacy>.webp`는 폴더가 아니므로 건드리지 않는다)
    - `resetDemo` 다음에 `main`과 `seedDatabase`에서 부른다
  - `cleanupFixtures`: `FIXTURE_PREFIX` 제목의 데모 실적도 지운다(이미 `is_seed = false` 조건으로 지워짐. 바꿀 필요가 없으면 그대로 둔다)

- [ ] **Step 1: 실패하는 테스트 추가** — `reset.test.ts`
  - `reset removes demo works and demo upload counts, keeps owner works`
  - `cleanupStorage empties portfolio-demo, removes stale uploads, keeps fresh ones` (`now`를 25시간 뒤로 넘겨 확인)
  - `cleanupStorage removes orphan work folders but keeps seed files and live work folders`
- [ ] **Step 2: 실패 확인** — `npm run test:int -- reset`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npx supabase db reset && npm run seed:local && npm run test:int`. 기대: 모두 PASS
- [ ] **Step 5: 커밋** — `feat(reset): Clear demo works, demo files, stale uploads and orphan folders nightly`

### Task 11: E2E와 문서

**Files:**
- Create: `tests/e2e/admin-works.spec.ts`, `tests/e2e/fixtures/photo.jpg`는 만들지 않는다(테스트 안에서 `sharp`로 버퍼를 만들어 `setInputFiles({ name, mimeType, buffer })`)
- Modify: `playwright.config.ts`, `tests/e2e/helpers.ts`, `README.md`, `docs/superpowers/specs/2026-12-07-jayeon-platform-design.md`(로드맵 표시만)

**Interfaces:**
- Produces
  - `helpers.ts`: `export async function loginAsOwner(page: Page)`. `OWNER_EMAIL` · `OWNER_PASSWORD` 환경 변수로 로그인 폼을 채운다
  - `playwright.config.ts`: 기존 `chromium` 프로젝트에 `testIgnore: /admin-works\.spec\.ts/`를 걸고, 새 프로젝트 `{ name: "works-cms", testMatch: /admin-works\.spec\.ts/, dependencies: ["chromium"] }`을 둔다. 공개 실적 수를 세는 `portfolio.spec.ts`와 겹치지 않게 하려는 것이다

- [ ] **Step 1: E2E 작성** — `admin-works.spec.ts` (`test.describe.configure({ mode: "serial" })`)
  - `owner creates a work, uploads a photo, and it appears on /portfolio`
    - 제목 `${"__test__"}e2e-<시각>`, 순서 0, 공개 체크
    - 사진 1장(2000x1500 jpeg)을 올리고 `완료`를 확인한다
    - `/portfolio`에서 그 실적의 썸네일 이미지가 보인다(`updateTag`가 반영됐다는 확인)
    - 마지막에 실적을 삭제한다(owner)
  - `demo work never appears on /portfolio`: demo로 로그인 → 공개 체크한 실적 + 사진 1장 → `/portfolio`에 제목 · 사진이 없다 → 삭제
  - `demo cannot edit a seed work`: 시드 실적 수정 화면에서 저장 → `데모 계정은 직접 만든 실적만 수정할 수 있습니다 (DB 권한으로 차단됨)`
- [ ] **Step 2: 실행** — `npm run build && npm run test:e2e`. 기대: 전체 PASS
- [ ] **Step 3: README 갱신**
  - 현재 단계 줄과 로드맵의 3단계 체크
  - "3단계: 시공실적 CMS" 섹션
    - 업로드 흐름 mermaid(설계 §5.4를 줄인 것)
    - 버킷 표
    - service role 두 모듈 설명. "보장은 Postgres 권한이 아니라 코드 격리와 테스트" 문장을 기존 "service role을 어디서 왜 쓰나"에 합친다
  - 권한 표에 works · work_images 행
  - 데모 계정의 한계에 데모 실적 규칙
  - 로컬 실행: `npm run seed`는 운영 DB에서 처음 한 번만 쓴다는 주의
  - `npm run test:int` 설명에 RLS(실적) · Storage · 이미지 저장 추가
- [ ] **Step 4: 전체 확인** — `npm run lint && npm run typecheck && npm run test:unit && npm run test:int && npm run build && npm run test:e2e`. 기대: 모두 성공
- [ ] **Step 5: 커밋** — `test(e2e): Cover works CMS flows; docs: Stage 3 README`

---

## 배포 메모 (구현 후, 사람이 확인)

1. 운영 Supabase에 마이그레이션 적용: `npx supabase db push --remote`(로그인 필요). 버킷 두 개와 정책이 생기는지 대시보드에서 확인한다.
2. Vercel에 `SUPABASE_SERVICE_ROLE_KEY`가 이미 있는지 확인한다(문의 API가 쓰므로 있어야 함).
3. 운영의 시드 `cover_path`는 마이그레이션이 null로 바꾼다. 공개 페이지는 재배포하면 갱신된다(`cacheLife("max")`).
4. owner 계정으로 "등록 → 공개 페이지 반영" 녹화(`docs/media/`), 프로필 README · Notion 동기화.
