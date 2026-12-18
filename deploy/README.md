# Live deploy (Cloudflare Tunnel → Oracle)

Public site: **https://sc-org-tools.rabbiteatter.app**  
Beta (auto-published tip): **https://sc-org-tools.rabbiteatter.app/beta**  
Tunnel target: **http://127.0.0.1:3100** → `deploy/proxy.mjs` (not exposed on the public NIC)

| Slot | URL | Bind | Checkout | Git tip |
| --- | --- | --- | --- | --- |
| Proxy | tunnel → `:3100` | `127.0.0.1:3100` | (prod tree `deploy/proxy.mjs`) | — |
| Prod | `/` | `127.0.0.1:3102` | `sc-org-tools` | `main` / approved |
| Beta | `/beta` | `127.0.0.1:3101` | `sc-org-tools-beta` | **`beta` branch** |

Hub link from `https://rabbiteatter.app` can point at that subdomain.

## 1. App on the server

```bash
cd /path/to/sc-org-tools
npm ci
cp deploy/env.production.example .env.production.local   # fill secrets
npm run build
```

Run with systemd (see `deploy/systemd/sc-org-tools.service`) or:

```bash
HOST=127.0.0.1 PORT=3102 npm run start -- -H 127.0.0.1 -p 3102
```

Start the path proxy (Cloudflare keeps targeting `:3100`):

```bash
PUBLIC_HOST=sc-org-tools.rabbiteatter.app node deploy/proxy.mjs   # or sc-org-tools-proxy.service
```

The proxy sets `X-Forwarded-Host` / `X-Forwarded-Proto` to the **public** hostname
(not `127.0.0.1:310x`). Without that, Next.js Server Actions reject POSTs
(`Invalid Server Actions request` / Origin vs x-forwarded-host mismatch).

Confirm it only listens locally:

```bash
ss -tlnp | grep -E '3100|3101|3102'
# expect 127.0.0.1 only — not 0.0.0.0
```

Do **not** open these ports in the Oracle security list / public firewall.

## 1b. Beta slot (`/beta`)

Source of truth: GitHub branch **`beta`**. Push any test tip there (force-with-lease is fine); Oracle’s timer rebuilds within a few minutes.

```bash
# Separate checkout so prod can stay on main while beta tracks tips
git clone <repo-url> /path/to/sc-org-tools-beta
cd /path/to/sc-org-tools-beta
git checkout -B beta origin/beta   # or publish-beta-tip.sh first
cp deploy/env.beta.example .env.production.local   # fill secrets; same DATABASE_URL OK
export NEXT_PUBLIC_BASE_PATH=/beta NEXT_PUBLIC_CHANNEL=beta
npm ci && npm run build
# systemd: sc-org-tools-beta.service + sc-org-tools-beta-refresh.timer
```

Publish a tip from a workstation/agent:

```bash
./deploy/scripts/publish-beta-tip.sh <commit-ish>
```

## 2. Discord

1. Developer Portal → OAuth2 → Redirects → add **both**:
   - `https://sc-org-tools.rabbiteatter.app/api/auth/discord/callback` (prod)
   - `https://sc-org-tools.rabbiteatter.app/beta/api/auth/discord/callback` (beta)
2. Set the matching URL in each slot’s `DISCORD_REDIRECT_URI`.

## 3. Cloudflare Tunnel

### Option A — Dashboard / token connector (no credentials JSON)

If you installed with `cloudflared service install <TOKEN>`:

1. Zero Trust → Networks → Tunnels → your tunnel  
2. Public hostname:
   - Subdomain: `sc-org-tools`
   - Domain: `rabbiteatter.app`
   - Type: HTTP  
   - URL: `http://127.0.0.1:3100`
3. Save. DNS CNAME is created automatically (proxied).

You do **not** need `config.yml` or a `<uuid>.json` for this path.

### Option B — File-based config

1. On the server user that runs cloudflared:

   ```bash
   cloudflared tunnel login
   cloudflared tunnel create sc-org-tools   # writes ~/.cloudflared/<TUNNEL_ID>.json
   ```

2. Copy `deploy/cloudflared/config.yml.example` → `~/.cloudflared/config.yml`  
   Fill `tunnel:` and `credentials-file:` with your Tunnel ID / JSON path.

3. Route DNS (once):

   ```bash
   cloudflared tunnel route dns sc-org-tools sc-org-tools.rabbiteatter.app
   ```

4. Install/run the service — see `deploy/systemd/cloudflared.service.example`.

`cert.pem` (from `tunnel login`) is **not** the same as the tunnel credentials JSON.

## 4. Database (accounts / RSI verification)

Without `DATABASE_URL`, production uses embedded PGlite on disk (`PGLITE_DATA_DIR`, default `./data/pglite` under the app working directory). That keeps Discord-linked RSI handles across `systemctl restart`. Prefer Postgres + `DATABASE_URL` when you can. Ensure the service user can write the data directory.

## 5. Smoke test

- https://sc-org-tools.rabbiteatter.app loads  
- Discord sign-in → claim/verify RSI handle → restart app → handle still on Profile / session  
- `http://YOUR_PUBLIC_IP:3100` fails from the internet  

## Files in this folder

| File | Purpose |
| --- | --- |
| `env.production.example` | Production env template |
| `env.beta.example` | Beta slot env template (`/beta` redirect URI) |
| `proxy.mjs` | Path proxy `:3100` → prod `:3102` + beta `:3101` |
| `cloudflared/config.yml.example` | File-based tunnel ingress |
| `systemd/sc-org-tools.service` | Prod Next.js on 127.0.0.1:3102 |
| `systemd/sc-org-tools-beta.service` | Beta Next.js on 127.0.0.1:3101 |
| `systemd/sc-org-tools-proxy.service` | Path proxy on 127.0.0.1:3100 |
| `systemd/sc-org-tools-beta-refresh.{service,timer}` | Auto-pull `origin/beta` |
| `scripts/refresh-beta.sh` | Rebuild+restart when `beta` tip moves |
| `scripts/publish-beta-tip.sh` | Force-push a SHA to branch `beta` |
| `systemd/cloudflared.service.example` | cloudflared using local config.yml |
