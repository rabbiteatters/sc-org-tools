-- Normalize mining_entries.material_type to Ore / Refined labels.
-- Inventory and craft usage stay keyed by exact material_name (case-insensitive),
-- so "Aluminum" (refined) never shares stock with "Aluminum (Ore)".

update mining_entries
set material_type = 'Ore',
    updated_at = now()
where
  material_name ~* '\(\s*(ore|raw)\s*\)'
  or lower(trim(coalesce(material_type, ''))) ~ '(^|[^a-z])(ore|raw)([^a-z]|$)'
  or lower(trim(material_name)) in (
    'aphorite',
    'beradom',
    'dolivine',
    'feynmaline',
    'glacosite',
    'hadanite',
    'inert materials',
    'janalite'
  );

update mining_entries
set material_type = 'Refined',
    updated_at = now()
where coalesce(material_type, '') is distinct from 'Ore'
  and (
    material_type is null
    or trim(material_type) = ''
    or lower(trim(material_type)) not in ('ore', 'refined')
  );
