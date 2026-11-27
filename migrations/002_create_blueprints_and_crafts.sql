create table if not exists blueprints (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('blueprint', 'wikelo')),
  description text,
  is_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists blueprint_materials (
  id text primary key,
  blueprint_id text not null references blueprints (id) on delete cascade,
  material_name text not null,
  quantity_per_craft double precision not null check (quantity_per_craft > 0)
);

create index if not exists blueprint_materials_blueprint_id_idx
  on blueprint_materials (blueprint_id);

create table if not exists craft_completions (
  id text primary key,
  blueprint_id text not null references blueprints (id),
  blueprint_name text not null,
  quantity integer not null check (quantity > 0),
  notes text,
  completed_at timestamptz not null default now()
);

create table if not exists craft_material_usage (
  id text primary key,
  craft_id text not null references craft_completions (id) on delete cascade,
  material_name text not null,
  quantity_used double precision not null check (quantity_used > 0)
);

create index if not exists craft_material_usage_material_name_idx
  on craft_material_usage (material_name);

insert into blueprints (id, name, kind, description, is_seed) values
  ('bp-quantanium-refine', 'Quantanium Stabilize & Refine', 'blueprint', 'Stabilize volatile Quantanium and refine for market or manufacture.', true),
  ('bp-compboard', 'CompBoard Assembly', 'blueprint', 'Common industrial component board from refined metals.', true),
  ('bp-power-plant-kit', 'Power Plant Repair Kit', 'blueprint', 'Field kit for mid-size ship power plant servicing.', true),
  ('bp-quantum-drive-parts', 'Quantum Drive Spare Pack', 'blueprint', 'Spare pack for civilian quantum drive maintenance.', true),
  ('wk-karna', 'Wikelo — Karna Reward Path', 'wikelo', 'Seeded Wikelo-style material turn-in for a Karna-class reward. Quantities are editable placeholders.', true),
  ('wk-demeco', 'Wikelo — Demeco Reward Path', 'wikelo', 'Seeded Wikelo-style turn-in path. Confirm live patch values before a big farm.', true),
  ('wk-custom-s38', 'Wikelo — Custom S38 Path', 'wikelo', 'Approximate commodity package often associated with Wikelo custom weapons.', true),
  ('wk-helmet-set', 'Wikelo — Armor Helm Bundle', 'wikelo', 'Org-facing stand-in for Wikelo armor/helmet exchange recipes.', true)
on conflict (id) do nothing;

insert into blueprint_materials (id, blueprint_id, material_name, quantity_per_craft) values
  ('bpm-qr-1', 'bp-quantanium-refine', 'Quantanium', 16),
  ('bpm-cb-1', 'bp-compboard', 'Aluminum', 20),
  ('bpm-cb-2', 'bp-compboard', 'Copper', 12),
  ('bpm-cb-3', 'bp-compboard', 'Titanium', 8),
  ('bpm-pp-1', 'bp-power-plant-kit', 'Tungsten', 15),
  ('bpm-pp-2', 'bp-power-plant-kit', 'Agricium', 6),
  ('bpm-pp-3', 'bp-power-plant-kit', 'Copper', 10),
  ('bpm-qd-1', 'bp-quantum-drive-parts', 'Quantanium', 8),
  ('bpm-qd-2', 'bp-quantum-drive-parts', 'Bexalite', 10),
  ('bpm-qd-3', 'bp-quantum-drive-parts', 'Titanium', 12),
  ('bpm-wk-1', 'wk-karna', 'Agricium', 40),
  ('bpm-wk-2', 'wk-karna', 'Tungsten', 60),
  ('bpm-wk-3', 'wk-karna', 'Diamond', 25),
  ('bpm-wk-4', 'wk-demeco', 'Bexalite', 35),
  ('bpm-wk-5', 'wk-demeco', 'Taranite', 30),
  ('bpm-wk-6', 'wk-demeco', 'Gold', 20),
  ('bpm-wk-7', 'wk-custom-s38', 'Laranite', 28),
  ('bpm-wk-8', 'wk-custom-s38', 'Borase', 40),
  ('bpm-wk-9', 'wk-custom-s38', 'Titanium', 50),
  ('bpm-wk-10', 'wk-helmet-set', 'Aluminum', 45),
  ('bpm-wk-11', 'wk-helmet-set', 'Tungsten', 20),
  ('bpm-wk-12', 'wk-helmet-set', 'Corundum', 18)
on conflict (id) do nothing;
