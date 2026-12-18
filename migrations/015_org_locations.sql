-- Per-org home and default refinery (org manage config; not shared across orgs).
alter table app_orgs
  add column if not exists home_location text,
  add column if not exists default_refinery_location text;

-- Seed from the legacy global base_location for any already-initialized orgs.
update app_orgs
set default_refinery_location = (
      select value from app_settings where key = 'base_location' limit 1
    ),
    home_location = coalesce(
      home_location,
      (select value from app_settings where key = 'base_location' limit 1)
    )
where default_refinery_location is null
  and exists (select 1 from app_settings where key = 'base_location' and value is not null);
