-- Gated beta channel access: invite codes + per-Discord grants.
-- App owner (hard-coded Discord id) always has access without a row here.

create table if not exists beta_invite_codes (
  id text primary key,
  code text not null,
  label text,
  -- null max_redemptions = reusable / unlimited; 1 = one-time invite.
  max_redemptions integer,
  redemption_count integer not null default 0,
  created_by text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (max_redemptions is null or max_redemptions >= 1),
  check (redemption_count >= 0)
);

create unique index if not exists beta_invite_codes_code_uidx
  on beta_invite_codes (lower(code));

create index if not exists beta_invite_codes_active_idx
  on beta_invite_codes (created_at desc)
  where revoked_at is null;

create table if not exists beta_access_grants (
  discord_id text primary key,
  invite_code_id text references beta_invite_codes (id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists beta_access_grants_active_idx
  on beta_access_grants (granted_at desc)
  where revoked_at is null;
