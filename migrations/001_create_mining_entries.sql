create table if not exists mining_entries (
  id text primary key,
  material_name text not null,
  material_type text,
  quantity double precision not null check (quantity > 0),
  quality double precision not null check (quality >= 0 and quality <= 100),
  location text,
  session_name text,
  notes text,
  mined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mining_entries_material_name_idx on mining_entries (material_name);
create index if not exists mining_entries_mined_at_idx on mining_entries (mined_at desc);
