# SC Org Tools

Star Citizen organization tools suite: mining tracker, craft planner, faction reputation tracker, and an SCMDB-style mission/blueprint catalog. Dark theme by default.

> Unofficial fan project. Not affiliated with, endorsed by, or sponsored by Cloud Imperium Games (CIG) or Roberts Space Industries (RSI). Star Citizen is a trademark of Cloud Imperium Rights LLC. Game data belongs to its respective owners and is attributed to the sources below.

## Tools

1. **Mining tracker** (`/`) — searchable UEX minables combobox; log quantity, purity %, location/session/notes; summaries by material and quality band.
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

## Verify craft + deduct

1. On `/`, log enough hauls covering a selected Wiki recipe’s materials (names must match).
2. Open `/craft`, search/select the recipe, quantity `1`.
3. Confirm Missing is `0`, then **Mark crafted / complete**.
4. Inventory available quantities drop; the craft appears under Completed crafts.

## Hosting

This is a Next.js app with server actions and a database (PGlite locally, Postgres in production), so it needs a Node host; static hosts such as GitHub Pages will not work.

## License

MIT (see [LICENSE](LICENSE)). Third-party data remains under its own terms.
