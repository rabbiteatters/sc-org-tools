-- Refining records where and how a lot was refined, and the yield that was
-- applied. Only refined lots made by the Refine action carry them; everything
-- else (unrefined lots, lots logged as refined) keeps them null.
alter table mining_entries
  add column if not exists refinery_location text,
  add column if not exists refine_method text,
  add column if not exists refine_yield double precision,
  add column if not exists refined_input_quantity double precision,
  add column if not exists refined_at timestamptz;

-- Small key/value store for org-wide settings (currently: base_location, the
-- default refinery for refining).
create table if not exists app_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
