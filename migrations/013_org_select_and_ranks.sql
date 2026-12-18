-- Per-user selected org, initialized app orgs (members + ranks), and
-- per-rank permissions that org leaders can edit.
alter table member_accounts
  add column if not exists selected_org_sid text;

-- Previous login timestamp (shifted from last_login_at on each Discord login)
-- so the landing page can show “welcome back … since …”.
alter table member_accounts
  add column if not exists previous_login_at timestamptz;

create table if not exists app_orgs (
  sid text primary key,
  name text,
  initialized_at timestamptz not null default now(),
  members_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_org_members (
  org_sid text not null references app_orgs (sid) on delete cascade,
  rsi_handle text not null,
  rank text,
  main boolean not null default false,
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (org_sid, rsi_handle)
);

create index if not exists app_org_members_handle_idx
  on app_org_members (lower(rsi_handle));

create table if not exists app_org_rank_permissions (
  org_sid text not null references app_orgs (sid) on delete cascade,
  rank text not null,
  can_manage_storage boolean not null default true,
  can_manage_crafts boolean not null default true,
  can_manage_rep boolean not null default true,
  can_view_members boolean not null default true,
  can_manage_ranks boolean not null default false,
  primary key (org_sid, rank)
);
