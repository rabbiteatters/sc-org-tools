-- Org storage beyond mined materials: lootable items, crafted outputs and
-- hand-counted materials. A line records who holds it and whether the holder
-- shares it with other guild members.
create table if not exists stock_items (
  id text primary key,
  item_name text not null,
  category text not null check (category in ('material', 'loot', 'crafted')),
  quantity double precision not null check (quantity > 0),
  holder_id text references crewmates (id) on delete set null,
  shared boolean not null default false,
  craft_id text references craft_completions (id) on delete cascade,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stock_items_item_name_idx
  on stock_items (lower(item_name));

-- Mined and picked-up entries can be held and shared too.
alter table mining_entries
  add column if not exists holder_id text references crewmates (id) on delete set null,
  add column if not exists shared boolean not null default false;
