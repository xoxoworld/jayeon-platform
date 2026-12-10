-- 생성 파일 — npx tsx scripts/gen-work-details-sql.ts로만 수정
-- Source: supabase/seed/work-details.json. Fills demo details into existing seed works
-- (matched by legacy_id) without overwriting values an admin already set.
-- started_on, completed_on and status are filled together, and only while the row still
-- has no dates and the default status; otherwise all three stay as they are, so the
-- dates can never end up out of order (works_dates_order).
update public.works w set
  title = coalesce(w.title, d.title),
  region_code = coalesce(w.region_code, d.region_code),
  started_on = case when w.started_on is null and w.completed_on is null and w.status = 'completed' then d.started_on else w.started_on end,
  completed_on = case when w.started_on is null and w.completed_on is null and w.status = 'completed' then d.completed_on else w.completed_on end,
  status = case when w.started_on is null and w.completed_on is null and w.status = 'completed' then d.status else w.status end,
  scale = coalesce(w.scale, d.scale), client_type = coalesce(w.client_type, d.client_type),
  summary = coalesce(w.summary, d.summary),
  is_featured = w.is_featured or d.is_featured
from (values
  (5871, '수원시 근린생활시설 골조 공사', 'gg-suwon', 'completed', '2025-03-17'::date, '2025-06-27'::date, '연면적 820㎡', 'company', '비계와 거푸집을 세워 지상층 골조를 올린 근린생활시설 신축 공사입니다. 안전 난간과 작업 발판을 갖추고 공정을 진행했습니다.', true),
  (5875, '화성시 단독주택 기초 콘크리트 공사', 'gg-hwaseong', 'completed', '2025-06-09'::date, '2025-07-25'::date, '건축면적 165㎡', 'individual', '단독주택 신축 부지의 기초 거푸집 설치와 철근 배근, 콘크리트 타설까지 기초 공사 전 과정을 맡았습니다.', false),
  (5878, '용인시 빌라 전체 리모델링', 'gg-yongin', 'in_progress', '2026-10-12'::date, null::date, '전용 59㎡', 'individual', '주방 가구와 타일 벽, 조명을 새로 들이고 바닥과 벽 마감을 바꾸는 세대 전체 리모델링입니다. 현재 마감 공사를 진행하고 있습니다.', true)
) as d(legacy_id, title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured)
where w.legacy_id = d.legacy_id and w.is_seed;
