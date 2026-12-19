-- Invite access duration: how long a redeemed grant stays valid.
-- null access_duration_seconds on a code = permanent access after redeem.
-- expires_at on a grant is set at redeem time (granted_at + duration).

alter table beta_invite_codes
  add column if not exists access_duration_seconds integer;

alter table beta_invite_codes
  drop constraint if exists beta_invite_codes_access_duration_check;

alter table beta_invite_codes
  add constraint beta_invite_codes_access_duration_check
  check (access_duration_seconds is null or access_duration_seconds >= 60);

alter table beta_access_grants
  add column if not exists expires_at timestamptz;

create index if not exists beta_access_grants_expires_idx
  on beta_access_grants (expires_at)
  where revoked_at is null and expires_at is not null;
