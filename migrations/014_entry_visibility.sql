-- Entry visibility: private (owner only) or shared to selected org SIDs.
-- owner_discord_id null = legacy open row (visible to everyone while auth is on).
alter table mining_entries
  add column if not exists owner_discord_id text,
  add column if not exists visibility text not null default 'private',
  add column if not exists shared_org_sids text[] not null default '{}';

alter table stock_items
  add column if not exists owner_discord_id text,
  add column if not exists visibility text not null default 'private',
  add column if not exists shared_org_sids text[] not null default '{}';

alter table craft_completions
  add column if not exists owner_discord_id text,
  add column if not exists visibility text not null default 'private',
  add column if not exists shared_org_sids text[] not null default '{}';

create index if not exists mining_entries_owner_idx
  on mining_entries (owner_discord_id);

create index if not exists stock_items_owner_idx
  on stock_items (owner_discord_id);

create index if not exists craft_completions_owner_idx
  on craft_completions (owner_discord_id);
