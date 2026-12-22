-- Chosen profile picture (RSI or Discord) and who may open the public profile.
alter table member_accounts
  add column if not exists avatar_source text not null default 'rsi';

alter table member_accounts
  add column if not exists profile_visibility text not null default 'private';

alter table member_accounts
  drop constraint if exists member_accounts_avatar_source_check;

alter table member_accounts
  add constraint member_accounts_avatar_source_check
  check (avatar_source in ('rsi', 'discord'));

alter table member_accounts
  drop constraint if exists member_accounts_profile_visibility_check;

alter table member_accounts
  add constraint member_accounts_profile_visibility_check
  check (profile_visibility in ('private', 'org', 'public'));
