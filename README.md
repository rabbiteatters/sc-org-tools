# SC Org Tools

Star Citizen organization tools suite: mining tracker, craft planner, faction reputation tracker, and an SCMDB-style mission/blueprint catalog. Dark theme by default.

> Unofficial fan project. Not affiliated with, endorsed by, or sponsored by Cloud Imperium Games (CIG) or Roberts Space Industries (RSI). Star Citizen is a trademark of Cloud Imperium Rights LLC. Game data belongs to its respective owners and is attributed to the sources below.

## Tools

1. **Mining tracker** (`/`) — searchable UEX minables combobox; log quantity, in-game quality (0–1000, slider + number, live band for the selected ore), location/session/notes; ledger, summaries and inventory show the quality band (B1–B8); the entry list filters by band with an inline "Quality" range like the storage rarity filter, laid out horizontally (drag the two dots, click a band for just that one, **All** resets; `node scripts/e2e-band-range.mjs`) and can group by band. Old purity % entries stay readable as "Legacy %".
   An **entry** is one mining run: a session with one or more materials, each with one or more quality lots (own quantity, each Unrefined or Refined). Lots of a run share a `mining_entries.run_id` (migration 011, `npm run migrate`; existing rows become single-lot runs). In the entry list, **Unrefined only** and **Refine all** / per-lot **Refine** (whole lot or a partial quantity) convert unrefined lots to refined; the notice bar offers **Undo**. Refining is also available from the storage detail. **Refine asks for a refinery and a refining method** and shows a live preview of the resulting refined SCU (yield), the fee, the time and, when a price is known, the value; the refinery, method and yield used are stored on the refined lot (`refinery_location`, `refine_method`, `refine_yield`, `refined_input_quantity`, `refined_at`, migration 012) so undo and totals stay correct. The default refinery is the lot's storage location if it is a refinery, else the **org base location**, else Levski; set or clear the base with **Make org base** / **Clear** in the refine dialog (`app_settings` table, preview: localStorage). **Station yield bonuses come from the UEX `refineries_yields` feed** (fetched live and cached for an hour; the bundled snapshot `src/lib/refinery-bonuses-snapshot.json`, regenerate with `node scripts/gen-refinery-bonuses.mjs`, is the offline and Preview Mode fallback). Method yield, fee and time live in the editable table `src/lib/refinery-data.ts` and are **unverified** community figures for game 4.10.3 (UEX only publishes 1-3 ratings for methods). Fees are display-only; prices come from the UEX commodities feed when it loads. Checks: `BASE_URL=http://127.0.0.1:3000 node scripts/e2e-runs.mjs`; `node scripts/screenshot-runs.mjs` saves dark-mode screenshots.
2. **Blueprints & Wikelo** (`/craft`) — live Star Citizen Wiki recipes (crafting blueprints + Wikelo turn-ins), searchable selector, needed/available/missing vs shared inventory, mark crafts complete (deducts materials). Local custom recipes still supported.
3. **Faction reputation** (`/rep`) — shared crewmate roster + faction standings; query who can run mission kinds.
4. **Missions & blueprints catalog** (`/catalog`) — SCMDB-style browser of Wiki missions + craft blueprints; mission crew eligibility from `/rep`; blueprint materials from org inventory.

5. **Account** (`/account`) — optional Discord login, RSI handle ownership proof and org membership check (see below).

Inventory is shared: available = mined totals − craft usage.

## Data sources

| Domain | Source |
| --- | --- |
| Minables | [UEX commodities](https://api.uexcorp.uk/2.0/commodities) (`is_extractable`) |
| Blueprints / Wikelo / missions | [Star Citizen Wiki API](https://api.star-citizen.wiki/) |
| Reputation factions | Star Citizen Wiki `/api/factions?filter[has_reputation]=true` |
| Live game / patch version | [SCMDB](https://scmdb.net/) `versions.json` (GitHub mirror first; full live build string), then [UEX `game_versions`](https://api.uexcorp.uk/2.0/game_versions) (short live/ptu), then bundled fallback. Wipe / home-location signals: curated table + major-version heuristic (no reliable public wipe API) |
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

Without `DATABASE_URL`, the app uses embedded PGlite. In production it persists under `PGLITE_DATA_DIR` (default `./data/pglite`) so Discord-linked RSI handles survive restarts; in development it is in-memory unless `PGLITE_DATA_DIR` is set. With `DATABASE_URL` set, it uses Postgres and `npm run build` applies migrations via `scripts/migrate.mjs`.

## Ore quality model

Star Citizen 4.8+ rolls each rock's quality as a 0–1000 value and quantizes it into **8 bands** with shared cut-offs (0–399, 400–599, 600–699, 700–799, 800–899, 900–949, 950–998, 999–1000). Every ore maps each band to its own fixed in-game value (band 8 is always 1000), so Iron band 4 is 710 while Gold band 4 is 786. The tracker stores the 0–1000 value (`mining_entries.ore_quality`); the old purity % stays in `quality` and is shown as a legacy badge, never converted. The craft planner is unchanged: the Wiki recipe API has no minimum-quality field.

Checks: `node scripts/smoke-ore-quality.mjs` (band model, bundled table, idempotent migration 007) and `BASE_URL=http://127.0.0.1:3000 node scripts/e2e-ore-quality.mjs` (browser).

## Verify craft + deduct

1. On `/`, log enough hauls covering a selected Wiki recipe’s materials (names must match).
2. Open `/craft`, search/select the recipe, quantity `1`.
3. Confirm Missing is `0`, then **Mark crafted / complete**.
4. Inventory available quantities drop; the craft appears under Completed crafts.

## Org membership verification

Optional. When the Discord variables below are set, members sign in with Discord, prove they own an RSI handle, and the app checks that handle against your org on RSI. Storage holdings (add, take, delete) are then limited to verified org members; everyone else sees a read-only notice. When the variables are not set, auth is off and the app behaves as before.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_CLIENT_ID` | yes | Discord application client ID |
| `DISCORD_CLIENT_SECRET` | yes | Discord application client secret |
| `DISCORD_REDIRECT_URI` | yes | Full callback URL, e.g. `https://your-host/api/auth/discord/callback`. Must match the Discord portal exactly. Its origin is also used for cookie security (`https` gives `Secure` cookies) |
| `SESSION_SECRET` | yes | Random string of at least 32 characters used to sign the session cookie (`openssl rand -base64 48`) |
| `ORG_SID` | recommended | Default org SID on RSI (the part after `/orgs/`). Members can also pick from their RSI memberships; without a selected/default org, handle ownership is verified but membership is not enforced |
| `ORG_SIDS` | no | Comma-separated SIDs if more than one org is set up for this app. When set, it replaces `ORG_SID` for membership and the Account org list |
| `DISCORD_GUILD_ID` | no | If set, users must be in this Discord server; their roles are stored and the `guilds.members.read` scope is requested |
| `ORG_CHECK_MAX_AGE_HOURS` | no | How old an org check may be before access is withheld until a re-check (default 168) |
| `ORG_RECHECK_COOLDOWN_SECONDS` | no | Minimum gap between RSI re-checks per user (default 30) |
| `DISCORD_API_BASE`, `DISCORD_AUTHORIZE_URL`, `RSI_BASE_URL` | no | Override the Discord and RSI endpoints. Used by the mock servers in tests |

Never commit these values. Set them in your host's environment.

## Live deploy (Cloudflare Tunnel)

For hosting behind Cloudflare on Oracle (e.g. `https://sc-org-tools.rabbiteatter.app` → `http://127.0.0.1:3100`), see **[`deploy/README.md`](deploy/README.md)** — env template, `cloudflared` config, and systemd units.

### Discord app setup

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create a New Application.
2. Under OAuth2, copy the Client ID and reset/copy the Client Secret.
3. Under OAuth2, Redirects, add the exact value of `DISCORD_REDIRECT_URI` (`/api/auth/discord/callback` on your host). For local dev use `http://127.0.0.1:3000/api/auth/discord/callback` and browse the app on `127.0.0.1`, not `localhost`, so the cookies match.
4. Scopes requested are `identify`, plus `guilds.members.read` when `DISCORD_GUILD_ID` is set. No bot is needed.
5. Apply migration `010_create_member_accounts.sql` to your Postgres (`npm run migrate`, which `npm run build` also runs when `DATABASE_URL` is set). PGlite applies it automatically.

### How verification works

1. **Discord login** (`/api/auth/discord/login`) with a state cookie; the session is an HMAC-signed httpOnly cookie valid for 7 days.
2. **Handle ownership**: on `/account` the user enters their RSI handle and gets a one-time code (`SCORG-XXXXXXXX`, valid 24 hours). They paste it into their RSI profile bio, and the server fetches `https://robertsspaceindustries.com/citizens/<handle>` and looks for the code. One handle per Discord account and one Discord account per handle (case-insensitive).
3. **Org list + select**: after verify, the public RSI organisations page is loaded and **Last checked** is stamped. The user picks an active org from that list (persisted as `selected_org_sid`). Membership is checked against the selected org (or `ORG_SID` when none is chosen yet).
4. **Org init + ranks**: if the selected org is not set up yet, **Initialize** scrapes the public RSI member list into `app_orgs` / `app_org_members` and seeds per-rank permissions. Org leaders (ranks with “manage ranks”, or titles like Director) can edit those permissions on Account.
5. **Re-check and unlink** are buttons on `/account`. Successful list refreshes re-stamp last-checked and drop orgs the user left. Only definitive membership results overwrite status; transient RSI errors do not.

Apply migration `013_org_select_and_ranks.sql` (`npm run migrate`) for selected org + initialized org tables.

RSI responses are cached (5 minutes, 1 minute for not-found), requests time out after 10 seconds, and there are global and per-user rate limits. The limiter is in memory, so limits apply per server instance. RSI can block datacenter IPs; the account page shows a clear "blocked" state if that happens.

### Preview mode

The static preview cannot do OAuth. `/account` and the nav chip show a clearly labelled demo member (`Demo_Pilot`, verified, org member) and the action buttons only show a "demo only" message.

### Run it all on your own machine

No hosting needed: the app, the database and Discord login can run locally.

1. Copy `.env.local.example` to `.env.local` (gitignored) and fill in `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `ORG_SID`, plus a `SESSION_SECRET` (the example shows how to generate one). Until the Discord values are set, login stays off and the app is open as before.
2. `npm run dev:local` serves on `http://127.0.0.1:3100`. Always browse via `127.0.0.1`, not `localhost`, so the redirect URI and cookies match.
3. `PGLITE_DATA_DIR=./data/pglite` (set in the example) makes the embedded PGlite database persistent: linked handles, stock and everything else survive restarts. Applied migrations are tracked in `schema_migrations`, so new migrations apply on the next start. It is ignored when `DATABASE_URL` is set. In production without Postgres, the same path is the default so verification is not wiped on restart. To start fresh, stop the server and delete `data/pglite`. Only one process should use the directory at a time.

### Tests

```bash
node scripts/smoke-rsi.mjs   # RSI parsers, session tokens, rate limiter, migration 010
node scripts/e2e-account.mjs # full login, code, verify, org check, unlink flow against mock Discord and RSI servers (starts its own next dev)
```

## Hosting

The full app is a Next.js app with server actions and a database (PGlite, or Postgres when `DATABASE_URL` is set), so it needs a Node host.

## Static preview (GitHub Pages)

A database-free, server-free demo of the same UI is published at **https://rabbiteatters.github.io/sc-org-tools/** (landing) with the tools under **`/preview/`**. The full shared app (Discord auth, Postgres/PGlite, org hub) lives at **https://sc-org-tools.rabbiteatter.app**.

The site root is a landing page (enter preview). The mining/storage/craft/catalog/rep suite lives under `/preview`.

In preview mode (`NEXT_PUBLIC_PREVIEW=1`) the app is a Next.js static export. Data lives in your browser's `localStorage` (seeded with sample crewmates, hauls, a craft and rep standings), so you can add, edit and delete entries; nothing is sent anywhere. A banner on tool pages links to the **live app**, says so, and has a **Reset demo** button. Catalogs (minables, blueprints, Wikelo missions, factions, Wiki missions) come from a trimmed snapshot in `preview/data/` instead of the `/api/*` routes. The footer still shows the live Star Citizen build (SCMDB/UEX from the browser) and a localStorage-backed patch banner (wipe / home / lost), matching the live UI without a server DB.

Differences from the full app (cannot be closed on GitHub Pages alone):

- Data is per browser and per device; nothing is shared between crewmates.
- No Discord OAuth, org membership checks, or shared Postgres/PGlite.
- Catalog data is a frozen snapshot, not live UEX / Star Citizen Wiki data.
- SCMDB enrichment is left out of the preview (CC BY-NC-ND 4.0, not redistributed). The catalog uses Wiki missions only.
- Server actions, API routes and the database are not part of the preview build; patch acknowledgement is localStorage-only.

Build and serve it locally:

```bash
npm ci
npm run build:preview   # writes ./out (basePath defaults to /sc-org-tools)
npm run preview         # serves ./out at http://127.0.0.1:4173/sc-org-tools/
node scripts/e2e-preview.mjs   # optional Playwright smoke test (landing → /preview)
```

E2E scripts treat `BASE_URL` as the site root (including any Pages basePath) and mount the tools at `/preview` via `scripts/app-base.mjs`.


Set `NEXT_PUBLIC_BASE_PATH=` (empty) to build for a site root. To refresh the catalog snapshot, run the full app with `SCMDB_ENRICHMENT=0 npm run dev` and then `npm run snapshot:preview -- http://127.0.0.1:3000`.

`.github/workflows/pages.yml` builds the preview and deploys it to GitHub Pages on every push to `main` (repository Settings, Pages, Source: GitHub Actions).

## License

MIT (see [LICENSE](LICENSE)). Third-party data remains under its own terms.
