-- Persist RSI star level (0–5) next to each org rank permission row so manage
-- UI and sorts do not depend only on name heuristics.
alter table app_org_rank_permissions
  add column if not exists rank_level integer;
