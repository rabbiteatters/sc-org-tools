-- Ore quality is now the in-game value 0-1000 (bands 1-8 are derived from it).
-- The legacy purity % column (`quality`, 0-100) is kept readable but is no
-- longer required for new rows; legacy rows are never rescaled automatically
-- because purity % and quality 0-1000 are different measures.

alter table mining_entries
  add column if not exists ore_quality integer
  check (ore_quality is null or (ore_quality >= 0 and ore_quality <= 1000));

alter table mining_entries
  alter column quality drop not null;

create index if not exists mining_entries_ore_quality_idx
  on mining_entries (ore_quality);
