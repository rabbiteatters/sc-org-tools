---
cursor:
  subagentId: "bc-9fdad4fb-041e-5115-b3f6-8bd26a647b5b"
---

# Ore quality: sources and methodology (SC Org Tools)

Researched 2026-12-13 (Europe/London). Game version of the data: **4.10.3-live.13220821** (PTU 5.0.0 tables are identical).

## Bottom line

A reliable source exists, so the feature was implemented. One correction to the original premise: the game does **not** have 10 bands with per-ore cut-offs. It has **8 bands with universal cut-offs**, and each ore maps every band to its **own fixed quality value** (band 8 is always 1000). The tracker models it that way.

## The mechanic

- Quality is an integer 0-1000, introduced in 4.7.0 with crafting.
- Since 4.8.0 the raw rolled value (normal distribution) is quantized into 8 bands. A rock/item then carries that ore's fixed value for the band, not the raw roll.
- Universal band cut-offs on the raw roll:

| Band | Raw range |
| --- | --- |
| 1 | 0-399 |
| 2 | 400-599 |
| 3 | 600-699 |
| 4 | 700-799 |
| 5 | 800-899 |
| 6 | 900-949 |
| 7 | 950-998 |
| 8 | 999-1000 |

- Per-ore values (what the player sees in game). Verified for every ore that each value lies inside its own universal band.
  - Iron: 325, 521, 664, 710, 874, 907, 970, 1000
  - Gold: 264, 553, 644, 786, 864, 916, 959, 1000
  - So band 4 is 710 for Iron and 786 for Gold; band 1 is 325 vs 264.

## Sources

1. **SCMDB `mining_data`** (primary at runtime). `mining_data-<version>.json` from https://scmdb.net/data, mirrored at https://github.com/KrovaxCode/SCMDB_DATA (`data/`). Extracted from the game files, versioned per build. Licence CC BY-NC-ND 4.0, so the app fetches it at runtime, caches in memory, and does not redistribute or modify it. Attribution is in the UI and README.
2. **Dumper's Repo `game-quality-bands.json`** (fallback and source of the bundled snapshot). https://github.com/Sinedrone-Sentinel/dumpers_repo (`src/data/game-quality-bands.json`). DataForge extract, Apache-2.0, so a bundled snapshot is allowed with attribution.
3. **Star Citizen Wiki "Ore quality"** (sanity check only). https://starcitizen.tools/Ore_quality. CC BY-SA, hand-maintained from observation ("observed qualities"), labelled with non-canon S-F tiers.

## Cross-check

- SCMDB vs Dumper's Repo: exact value-for-value match for every mineable ore and gem (37 ores). The bundled snapshot generator (`scripts/gen-fallback-ore-quality.mjs`) refuses to write unless both agree.
- Both vs the wiki: re-run on 2026-12-13, 31 of 35 ore rows identical. The four differences look like wiki typos (one value off or two values transposed in a row, where the other two sources agree and the value sits inside the expected band):
  - Corundum band 1: wiki 318, data 309
  - Gold band 1: wiki 359, data 264
  - Quartz band 2: wiki 552, data 522
  - Janalite bands 3 and 6: wiki 623/929, data 632/926
- The wiki describes the same structure (seven values plus a perfect 1000), which is consistent with 8 bands.

## Confidence

High for the band cut-offs and per-ore values for 4.10.3: two independent game-data extractions agree exactly, and the structure is consistent with the wiki. Medium-low on longevity: CIG can retune the values in any patch, which is why the app reads the live source first and shows the data's game version in the UI.

## Licence handling in the app

- SCMDB (CC BY-NC-ND 4.0): runtime fetch, in-memory cache, not stored in the repo.
- Dumper's Repo (Apache-2.0): bundled snapshot in `src/lib/ore-quality-fallback.ts`, attributed.
- Attribution string shown on the mining page and in the README.

## Gaps and follow-ups

- Craft planner unchanged. The Wiki API recipes have no minimum-quality field. SCMDB blueprint data does carry `minQuality` per slot, so a follow-up could add quality-aware planning, but inventory and craft usage are keyed by material name only, so deducting by band would need a larger change.
- Legacy purity % entries are kept as-is in the old `quality` column and shown as "Legacy %"; nothing is converted. A x10 estimate is only offered as a hint when editing.
- Ores without a table (a few non-mineable commodities) fall back to the shared band cut-offs with no per-ore value.
- `scripts/e2e-ore-refined.mjs` and `scripts/e2e-craft.mjs` were already broken before this change (they use filters/placeholders the UI no longer has). `e2e-raw-gems.mjs` and the new `e2e-ore-quality.mjs` pass.
