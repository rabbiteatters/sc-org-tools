-- Hide revoked invite codes from the owner list and cut grants that used them.
-- Users who lost access that way can request a renew; the owner approves or dismisses.

create table if not exists beta_access_renew_requests (
  discord_id text primary key,
  invite_code_id text references beta_invite_codes (id) on delete set null,
  requested_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists beta_access_renew_requests_pending_idx
  on beta_access_renew_requests (requested_at desc)
  where resolved_at is null;

-- Existing revoked codes should also drop grants that were issued from them.
update beta_access_grants as g
set revoked_at = coalesce(g.revoked_at, c.revoked_at, now())
from beta_invite_codes as c
where g.invite_code_id = c.id
  and c.revoked_at is not null
  and g.revoked_at is null;
