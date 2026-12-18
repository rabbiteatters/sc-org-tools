-- Homepage widget layouts (per-user + org default) and org announcements.

alter table app_orgs
  add column if not exists home_layout jsonb;

create table if not exists member_home_layouts (
  discord_id text not null,
  org_sid text,
  layout jsonb not null,
  updated_at timestamptz not null default now()
);

-- One personal layout (org_sid null) and one override per org per user.
create unique index if not exists member_home_layouts_personal_uidx
  on member_home_layouts (discord_id)
  where org_sid is null;

create unique index if not exists member_home_layouts_org_uidx
  on member_home_layouts (discord_id, org_sid)
  where org_sid is not null;

create index if not exists member_home_layouts_org_sid_idx
  on member_home_layouts (org_sid)
  where org_sid is not null;

create table if not exists org_announcements (
  id text primary key,
  org_sid text not null references app_orgs (sid) on delete cascade,
  title text not null,
  body text not null,
  created_by text not null,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published boolean not null default true,
  pinned boolean not null default false
);

create index if not exists org_announcements_org_idx
  on org_announcements (org_sid, pinned desc, updated_at desc);
