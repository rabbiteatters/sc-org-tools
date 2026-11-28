-- Normalize mining_entries.material_type to Raw / Refined / Gem labels.
-- Inventory and craft usage stay keyed by exact material_name (case-insensitive).
-- Renames legacy "Ore" → "Raw" and pulls gemstones out of Raw into Gem.

-- Gems first (FPS / ROC gemstones; not Raw metal ore)
update mining_entries
set material_type = 'Gem',
    updated_at = now()
where
  lower(trim(material_name)) in (
    'aphorite',
    'beradom',
    'carinite',
    'carinite (pure)',
    'caranite',
    'caranite (raw)',
    'dolivine',
    'feynmaline',
    'glacosite',
    'hadanite',
    'jaclium',
    'jaclium (ore)',
    'janalite',
    'sadaryx',
    'sadaryx (raw)',
    'saldynium (ore)'
  )
  or lower(trim(regexp_replace(material_name, '\s*\(\s*(ore|raw|pure)\s*\)\s*$', '', 'i')))
    in (
      'aphorite',
      'beradom',
      'carinite',
      'caranite',
      'dolivine',
      'feynmaline',
      'glacosite',
      'hadanite',
      'jaclium',
      'janalite',
      'sadaryx',
      'saldynium'
    )
  or lower(trim(coalesce(material_type, ''))) ~ '\ygems?\y|\ygemstone\y';

-- Raw (includes former Ore labels and (Ore)/(Raw) name suffixes)
update mining_entries
set material_type = 'Raw',
    updated_at = now()
where
  coalesce(material_type, '') is distinct from 'Gem'
  and (
    material_name ~* '\(\s*(ore|raw)\s*\)'
    or lower(trim(coalesce(material_type, ''))) in ('ore', 'raw')
    or lower(trim(coalesce(material_type, ''))) ~ '(^|[^a-z])(ore|raw)([^a-z]|$)'
    or lower(trim(material_name)) = 'inert materials'
  );

-- Everything else that is not already Raw/Gem → Refined
update mining_entries
set material_type = 'Refined',
    updated_at = now()
where coalesce(material_type, '') is distinct from 'Raw'
  and coalesce(material_type, '') is distinct from 'Gem'
  and (
    material_type is null
    or trim(material_type) = ''
    or lower(trim(material_type)) not in ('raw', 'refined', 'gem', 'ore')
  );
