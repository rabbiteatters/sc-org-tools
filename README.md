# SC Org Tools

Star Citizen organization tools suite.

## Tools

1. **Mining tracker** (`/`) — log material name/type, quantity, purity %, optional location/session/notes; summaries by material and quality band.
2. **Blueprints & Wikelo** (`/craft`) — pick a blueprint/mission and quantity, compare needed vs shared inventory, mark crafts complete (deducts materials).

Inventory is shared: available = mined totals − craft usage.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

Without `DATABASE_URL`, the app uses in-process PGlite (migrations applied on first query). With `DATABASE_URL` set (published app), it uses Postgres and `npm run build` applies migrations via `scripts/migrate.mjs`.

## Verify craft + deduct

1. On `/`, log enough hauls for a seeded recipe (e.g. CompBoard: Aluminum 20, Copper 12, Titanium 8).
2. Open `/craft`, select **CompBoard Assembly**, quantity `1`.
3. Confirm Missing is `0`, then **Mark crafted / complete**.
4. Inventory available quantities drop by the recipe amounts; the craft appears under Completed crafts.
