create table if not exists crewmates (
  id text primary key,
  name text not null,
  callsign text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists crewmates_name_lower_idx
  on crewmates (lower(name));

create table if not exists crewmate_reputations (
  id text primary key,
  crewmate_id text not null references crewmates (id) on delete cascade,
  faction_id text not null,
  faction_name text not null,
  rep_value double precision not null default 0,
  standing_label text,
  notes text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (crewmate_id, faction_id)
);

create index if not exists crewmate_reputations_faction_id_idx
  on crewmate_reputations (faction_id);

create index if not exists crewmate_reputations_rep_value_idx
  on crewmate_reputations (rep_value);

create index if not exists crewmate_reputations_crewmate_id_idx
  on crewmate_reputations (crewmate_id);
