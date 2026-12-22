-- Which profile details other viewers may see on /profile/<handle>.
-- Defaults match the current visitor page: picture, handle, and orgs on; Discord identity off.
alter table member_accounts
  add column if not exists profile_show_picture boolean not null default true;

alter table member_accounts
  add column if not exists profile_show_handle boolean not null default true;

alter table member_accounts
  add column if not exists profile_show_orgs boolean not null default true;

alter table member_accounts
  add column if not exists profile_show_discord boolean not null default false;
