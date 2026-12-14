# SC Org Tools

Star Citizen organization tools suite: mining tracker, craft planner, faction reputation tracker, and an SCMDB-style mission/blueprint catalog. Dark theme by default.

> Unofficial fan project. Not affiliated with, endorsed by, or sponsored by Cloud Imperium Games (CIG) or Roberts Space Industries (RSI). Star Citizen is a trademark of Cloud Imperium Rights LLC. Game data belongs to its respective owners and is attributed to the sources below.

## Tools

1. **Mining tracker** (`/`) — searchable UEX minables combobox; log quantity, in-game quality (0–1000, slider + number, live band for the selected ore), location/session/notes; ledger, summaries and inventory show the quality band (B1–B8); the entry list filters by band with an inline "Quality" range like the storage rarity filter, laid out horizontally (drag the two dots, click a band for just that one, **All** resets; `node scripts/e2e-band-range.mjs`) and can group by band. Old purity % entries stay readable as "Legacy %".
   An **entry** is one mining run: a session with one or more materials, each with one or more quality lots (own quantity, each Unrefined or Refined). Lots of a run share a `mining_entries.run_id` (migration 011, `npm run migrate`; existing rows become single-lot runs). In the entry list, **Unrefined only** and **Refine all** / per-lot **Refine** (whole lot or a partial quantity) convert unrefined lots to refined; the notice bar offers **Undo**. Refining is also available from the storage detail. **Refine asks for a refinery and a refining method** and shows a live preview of the resulting refined SCU (yield), the fee, the time and, when a price is known, the value; the refinery, method and yield used are stored on the refined lot (`refinery_location`, `refine_method`, `refine_yield`, `refined_input_quantity`, `refined_at`, migration 012) so undo and totals stay correct. The default refinery is the lot's storage location if it is a refinery, else the **org base location**, else Levski; set or clear the base with **Make org base** / **Clear** in the refine dialog (`app_settings` table, preview: localStorage). **Station yield bonuses come from the UEX `refineries_yields` feed** (fetched live and cached for an hour; the bundled snapshot `src/lib/refinery-bonuses-snapshot.json`, regenerate with `node scripts/gen-refinery-bonuses.mjs`, is the offline and Preview Mode fallback). Method yield, fee and time live in the editable table `src/lib/refinery-data.ts` and are **unverified** community figures for game 4.10.3 (UEX only publishes 1-3 ratings for methods). Fees are display-only; prices come from the UEX commodities feed when it loads. Checks: `BASE_URL=http://127.0.0.1:3000 node scripts/e2e-runs.mjs`; `node scripts/screenshot-runs.mjs` saves dark-mode screenshots.
2. **Blueprints & Wikelo** (`/craft`) — live Star Citizen Wiki recipes (crafting blueprints + Wikelo turn-ins), searchable selector, needed/available/missing vs shared inventory, mark crafts complete (deducts materials). Local custom recipes still supported.
3. **Faction reputation** (`/rep`) — shared crewmate roster + faction standings; query who can run mission kinds.
4. **Missions & blueprints catalog** (`/catalog`) — SCMDB-style browser of Wiki missions + craft blueprints; mission crew eligibility from `/rep`; blueprint materials from org inventory.

Inventory is shared: available = mined totals − craft usage.

## Data sources

| Domain | Source |
| --- | --- |
| Minables | [UEX commodities](https://api.uexcorp.uk/2.0/commodities) (`is_extractable`) |
| Blueprints / Wikelo / missions | [Star Citizen Wiki API](https://api.star-citizen.wiki/) |
| Reputation factions | Star Citizen Wiki `/api/factions?filter[has_reputation]=true` |
| Ore quality bands | [SCMDB](https://scmdb.net/) `mining_data` (CC BY-NC-ND 4.0), fetched at runtime and cached in memory, not redistributed; falls back to [Dumper's Repo](https://github.com/Sinedrone-Sentinel/dumpers_repo) `game-quality-bands.json` (Apache-2.0, extracted from the game DataForge), then to a bundled snapshot of the latter (game version 4.10.3-live.13220821, regenerate with `node scripts/gen-fallback-ore-quality.mjs`) |
| Mission browse enrichment | [SCMDB](https://scmdb.net/) public data (CC BY-NC-ND 4.0), fetched at runtime, cached in memory, not redistributed |

Endpoints cache in-memory and fall back to bundled snapshots if upstream is down. Status banners show `live` / `cached` / `fallback`.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

```bash
npm run verify:apis
node scripts/smoke-local.mjs
```

Without `DATABASE_URL`, the app uses in-process PGlite (migrations applied on first query). With `DATABASE_URL` set (published app), it uses Postgres and `npm run build` applies migrations via `scripts/migrate.mjs`.

## Ore quality model

Star Citizen 4.8+ rolls each rock's quality as a 0–1000 value and quantizes it into **8 bands** with shared cut-offs (0–399, 400–599, 600–699, 700–799, 800–899, 900–949, 950–998, 999–1000). Every ore maps each band to its own fixed in-game value (band 8 is always 1000), so Iron band 4 is 710 while Gold band 4 is 786. The tracker stores the 0–1000 value (`mining_entries.ore_quality`); the old purity % stays in `quality` and is shown as a legacy badge, never converted. The craft planner is unchanged: the Wiki recipe API has no minimum-quality field.

Checks: `node scripts/smoke-ore-quality.mjs` (band model, bundled table, idempotent migration 007) and `BASE_URL=http://127.0.0.1:3000 node scripts/e2e-ore-quality.mjs` (browser).

## Verify craft + deduct

1. On `/`, log enough hauls covering a selected Wiki recipe’s materials (names must match).
2. Open `/craft`, search/select the recipe, quantity `1`.
3. Confirm Missing is `0`, then **Mark crafted / complete**.
4. Inventory available quantities drop; the craft appears under Completed crafts.

## Hosting

The full app is a Next.js app with server actions and a database (PGlite locally, Postgres in production), so it needs a Node host.

## Static preview (GitHub Pages)

A database-free, server-free demo of the same UI is published at **https://rabbiteatters.github.io/sc-org-tools/**.

In preview mode (`NEXT_PUBLIC_PREVIEW=1`) the app is a Next.js static export. Data lives in your browser's `localStorage` (seeded with sample crewmates, hauls, a craft and rep standings), so you can add, edit and delete entries; nothing is sent anywhere. A banner on every page says so and has a **Reset demo** button. Catalogs (minables, blueprints, Wikelo missions, factions, Wiki missions) come from a trimmed snapshot in `preview/data/` instead of the `/api/*` routes.

Differences from the full app:

- Data is per browser and per device; nothing is shared between crewmates.
- Catalog data is a frozen snapshot, not live UEX / Star Citizen Wiki data.
- SCMDB enrichment is left out of the preview (CC BY-NC-ND 4.0, not redistributed). The catalog uses Wiki missions only.
- Server actions, API routes and the database are not part of the preview build.

Build and serve it locally:

```bash
npm ci
npm run build:preview   # writes ./out (basePath defaults to /sc-org-tools)
npm run preview         # serves ./out at http://127.0.0.1:4173/sc-org-tools/
node scripts/e2e-preview.mjs   # optional Playwright smoke test
```

Set `NEXT_PUBLIC_BASE_PATH=` (empty) to build for a site root. To refresh the catalog snapshot, run the full app with `SCMDB_ENRICHMENT=0 npm run dev` and then `npm run snapshot:preview -- http://127.0.0.1:3000`.

`.github/workflows/pages.yml` builds the preview and deploys it to GitHub Pages on every push to `main` (repository Settings, Pages, Source: GitHub Actions).

## License

MIT (see [LICENSE](LICENSE)). Third-party data remains under its own terms.
