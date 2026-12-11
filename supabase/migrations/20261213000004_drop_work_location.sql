-- Stage 5 follow-up: works.location (free-text) was replaced by region_code
-- (fixed 시·군·구 list) in 20261213000001. Production had no non-demo values
-- left when this was written (checked 2026-12-11), so the column is dropped.
-- Column-level grants on location go away with the column.
alter table public.works drop column location;
