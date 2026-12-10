-- Stage 5: portfolio details.
--   regions: read-only reference table (서울 25 + 경기 31 + 인천 10) for the work map/filters.
--   works:   region_code, status, started_on, scale, client_type, summary, is_featured.
-- works.location is intentionally kept; it is dropped in a follow-up migration
-- once all readers use region_code.

-- ── regions ───────────────────────────────────────────────────────────────
create table public.regions (
  code        text primary key check (code ~ '^(seoul|gg|ic)-[a-z]+$'),
  sido        text not null check (sido in ('서울특별시', '경기도', '인천광역시')),
  name        text not null,
  lat         double precision not null,
  lng         double precision not null,
  sort_order  int not null
);

alter table public.regions enable row level security;

create policy "regions are public" on public.regions
  for select to anon, authenticated using (true);

revoke all on public.regions from anon, authenticated;
grant select on public.regions to anon, authenticated;

-- Coordinates are approximate city / county / district office locations.
insert into public.regions (code, sido, name, lat, lng, sort_order) values
  -- 서울특별시 (25)
  ('seoul-jongno',       '서울특별시', '종로구',   37.5735, 126.9790,   1),
  ('seoul-jung',         '서울특별시', '중구',     37.5641, 126.9979,   2),
  ('seoul-yongsan',      '서울특별시', '용산구',   37.5324, 126.9906,   3),
  ('seoul-seongdong',    '서울특별시', '성동구',   37.5634, 127.0369,   4),
  ('seoul-gwangjin',     '서울특별시', '광진구',   37.5385, 127.0824,   5),
  ('seoul-dongdaemun',   '서울특별시', '동대문구', 37.5744, 127.0396,   6),
  ('seoul-jungnang',     '서울특별시', '중랑구',   37.6063, 127.0926,   7),
  ('seoul-seongbuk',     '서울특별시', '성북구',   37.5894, 127.0167,   8),
  ('seoul-gangbuk',      '서울특별시', '강북구',   37.6397, 127.0257,   9),
  ('seoul-dobong',       '서울특별시', '도봉구',   37.6688, 127.0471,  10),
  ('seoul-nowon',        '서울특별시', '노원구',   37.6542, 127.0568,  11),
  ('seoul-eunpyeong',    '서울특별시', '은평구',   37.6027, 126.9291,  12),
  ('seoul-seodaemun',    '서울특별시', '서대문구', 37.5791, 126.9368,  13),
  ('seoul-mapo',         '서울특별시', '마포구',   37.5663, 126.9019,  14),
  ('seoul-yangcheon',    '서울특별시', '양천구',   37.5170, 126.8665,  15),
  ('seoul-gangseo',      '서울특별시', '강서구',   37.5509, 126.8495,  16),
  ('seoul-guro',         '서울특별시', '구로구',   37.4954, 126.8874,  17),
  ('seoul-geumcheon',    '서울특별시', '금천구',   37.4568, 126.8956,  18),
  ('seoul-yeongdeungpo', '서울특별시', '영등포구', 37.5264, 126.8963,  19),
  ('seoul-dongjak',      '서울특별시', '동작구',   37.5124, 126.9393,  20),
  ('seoul-gwanak',       '서울특별시', '관악구',   37.4784, 126.9516,  21),
  ('seoul-seocho',       '서울특별시', '서초구',   37.4837, 127.0324,  22),
  ('seoul-gangnam',      '서울특별시', '강남구',   37.5172, 127.0473,  23),
  ('seoul-songpa',       '서울특별시', '송파구',   37.5145, 127.1059,  24),
  ('seoul-gangdong',     '서울특별시', '강동구',   37.5301, 127.1238,  25),
  -- 경기도 (31 시·군)
  ('gg-suwon',           '경기도', '수원시',     37.2636, 127.0286,  26),
  ('gg-seongnam',        '경기도', '성남시',     37.4201, 127.1265,  27),
  ('gg-goyang',          '경기도', '고양시',     37.6584, 126.8320,  28),
  ('gg-yongin',          '경기도', '용인시',     37.2411, 127.1776,  29),
  ('gg-bucheon',         '경기도', '부천시',     37.5034, 126.7660,  30),
  ('gg-ansan',           '경기도', '안산시',     37.3219, 126.8309,  31),
  ('gg-anyang',          '경기도', '안양시',     37.3943, 126.9568,  32),
  ('gg-namyangju',       '경기도', '남양주시',   37.6360, 127.2165,  33),
  ('gg-hwaseong',        '경기도', '화성시',     37.1995, 126.8312,  34),
  ('gg-pyeongtaek',      '경기도', '평택시',     36.9921, 127.1129,  35),
  ('gg-uijeongbu',       '경기도', '의정부시',   37.7381, 127.0337,  36),
  ('gg-siheung',         '경기도', '시흥시',     37.3800, 126.8030,  37),
  ('gg-paju',            '경기도', '파주시',     37.7599, 126.7800,  38),
  ('gg-gimpo',           '경기도', '김포시',     37.6153, 126.7157,  39),
  ('gg-gwangmyeong',     '경기도', '광명시',     37.4786, 126.8644,  40),
  ('gg-gwangju',         '경기도', '광주시',     37.4294, 127.2550,  41),
  ('gg-gunpo',           '경기도', '군포시',     37.3617, 126.9352,  42),
  ('gg-hanam',           '경기도', '하남시',     37.5393, 127.2148,  43),
  ('gg-osan',            '경기도', '오산시',     37.1498, 127.0772,  44),
  ('gg-icheon',          '경기도', '이천시',     37.2720, 127.4350,  45),
  ('gg-anseong',         '경기도', '안성시',     37.0080, 127.2798,  46),
  ('gg-uiwang',          '경기도', '의왕시',     37.3446, 126.9683,  47),
  ('gg-yangju',          '경기도', '양주시',     37.7853, 127.0457,  48),
  ('gg-guri',            '경기도', '구리시',     37.5943, 127.1296,  49),
  ('gg-pocheon',         '경기도', '포천시',     37.8949, 127.2003,  50),
  ('gg-dongducheon',     '경기도', '동두천시',   37.9036, 127.0606,  51),
  ('gg-gwacheon',        '경기도', '과천시',     37.4292, 126.9876,  52),
  ('gg-yeoju',           '경기도', '여주시',     37.2983, 127.6370,  53),
  ('gg-yangpyeong',      '경기도', '양평군',     37.4917, 127.4876,  54),
  ('gg-gapyeong',        '경기도', '가평군',     37.8315, 127.5095,  55),
  ('gg-yeoncheon',       '경기도', '연천군',     38.0964, 127.0748,  56),
  -- 인천광역시 (8 구 + 강화군 + 옹진군)
  ('ic-jung',            '인천광역시', '중구',     37.4738, 126.6216,  57),
  ('ic-dong',            '인천광역시', '동구',     37.4739, 126.6432,  58),
  ('ic-michuhol',        '인천광역시', '미추홀구', 37.4636, 126.6502,  59),
  ('ic-yeonsu',          '인천광역시', '연수구',   37.4102, 126.6783,  60),
  ('ic-namdong',         '인천광역시', '남동구',   37.4468, 126.7313,  61),
  ('ic-bupyeong',        '인천광역시', '부평구',   37.5071, 126.7219,  62),
  ('ic-gyeyang',         '인천광역시', '계양구',   37.5372, 126.7377,  63),
  ('ic-seo',             '인천광역시', '서구',     37.5455, 126.6760,  64),
  ('ic-ganghwa',         '인천광역시', '강화군',   37.7469, 126.4879,  65),
  ('ic-ongjin',          '인천광역시', '옹진군',   37.4466, 126.6366,  66);

-- ── works columns ─────────────────────────────────────────────────────────
alter table public.works
  add column region_code text references public.regions (code),
  add column status text not null default 'completed'
    check (status in ('in_progress', 'completed')),
  add column started_on date,
  add column scale text check (char_length(scale) <= 40),
  add column client_type text check (client_type in ('individual', 'company', 'public')),
  add column summary text check (char_length(summary) <= 300),
  add column is_featured boolean not null default false,
  add constraint works_in_progress_no_completed
    check (status <> 'in_progress' or completed_on is null),
  add constraint works_dates_order
    check (started_on is null or completed_on is null or started_on <= completed_on);

create index works_region_idx on public.works (region_code);

-- ── privileges ────────────────────────────────────────────────────────────
grant insert (region_code, status, started_on, scale, client_type, summary, is_featured)
  on public.works to authenticated;
grant update (region_code, status, started_on, scale, client_type, summary, is_featured)
  on public.works to authenticated;
