-- Live Star Citizen patch tracking: last-seen / acknowledged version, patch
-- events (wipe + home-location signals), and inventory snapshots for lost-item
-- reports after a patch.

create table if not exists game_version_state (
  id text primary key default 'default',
  live_version text,
  short_version text,
  channel text,
  source text,
  checked_at timestamptz,
  acknowledged_version text,
  acknowledged_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint game_version_state_singleton check (id = 'default')
);

insert into game_version_state (id)
values ('default')
on conflict (id) do nothing;

create table if not exists game_patch_events (
  id text primary key,
  from_version text,
  to_version text not null,
  detected_at timestamptz not null default now(),
  wipe boolean,
  wipe_confidence text not null default 'unknown'
    check (wipe_confidence in ('known', 'heuristic', 'manual', 'unknown')),
  home_before text,
  home_after text,
  home_changed boolean not null default false,
  items_moved integer not null default 0,
  lost_item_count integer not null default 0,
  status text not null default 'pending'
    check (status in ('pending', 'applied', 'dismissed')),
  notes text,
  acknowledged_by text,
  acknowledged_at timestamptz,
  applied_at timestamptz
);

create index if not exists game_patch_events_status_idx
  on game_patch_events (status, detected_at desc);

create table if not exists inventory_snapshots (
  id text primary key,
  patch_event_id text not null references game_patch_events (id) on delete cascade,
  kind text not null check (kind in ('pre_patch', 'lost_report')),
  created_at timestamptz not null default now(),
  payload jsonb not null
);

create index if not exists inventory_snapshots_event_idx
  on inventory_snapshots (patch_event_id, kind);
