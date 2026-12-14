-- An entry is one run/session that can hold several materials, each at several
-- qualities. Every material/quality lot stays one mining_entries row (so stock,
-- holders and crafts keep working); run_id groups the lots of one entry.
-- Existing rows become single-lot entries (run_id = id), so they keep working.
alter table mining_entries
  add column if not exists run_id text;

update mining_entries
set run_id = id
where run_id is null;

create index if not exists mining_entries_run_id_idx
  on mining_entries (run_id);
