-- Items can be picked up (looted) instead of mined; they carry a fixed quality of 0 or 500.
-- Existing rows are all mined.
alter table mining_entries
  add column if not exists source text not null default 'mined'
  check (source in ('mined', 'picked_up'));
