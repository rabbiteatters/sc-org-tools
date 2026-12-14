-- Org membership verification: a Discord login linked to one RSI handle.
-- The handle is proven by a one-time code in the RSI profile bio, then the
-- handle is checked against the organisation on RSI. One handle per Discord
-- account and one Discord account per handle (case-insensitive).
create table if not exists member_accounts (
  id text primary key,
  discord_id text not null unique,
  discord_username text not null,
  discord_global_name text,
  avatar text,
  guild_member boolean not null default false,
  discord_roles jsonb not null default '[]'::jsonb,
  rsi_handle text,
  verification_code text,
  verification_issued_at timestamptz,
  handle_verified_at timestamptz,
  org_member boolean not null default false,
  org_status text,
  org_checked_at timestamptz,
  org_rank text,
  last_login_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (handle_verified_at is null or rsi_handle is not null)
);

create unique index if not exists member_accounts_rsi_handle_key
  on member_accounts (lower(rsi_handle))
  where rsi_handle is not null;
