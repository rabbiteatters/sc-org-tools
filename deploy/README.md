# Live deploy (Cloudflare Tunnel → Oracle)

Public site: **https://sc-org-tools.rabbiteatter.app**  
Origin on the server: **http://127.0.0.1:3100** (not exposed on the public NIC)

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
HOST=127.0.0.1 PORT=3100 npm run start
```

Confirm it only listens locally:

```bash
ss -tlnp | grep 3100
# expect 127.0.0.1:3100 — not 0.0.0.0:3100
```

Do **not** open 3100 in the Oracle security list / public firewall.

## 2. Discord

1. Developer Portal → OAuth2 → Redirects → add exactly:
   `https://sc-org-tools.rabbiteatter.app/api/auth/discord/callback`
2. Set the same URL in `DISCORD_REDIRECT_URI` on the server.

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
| `cloudflared/config.yml.example` | File-based tunnel ingress |
| `systemd/sc-org-tools.service` | Next.js on 127.0.0.1:3100 |
| `systemd/cloudflared.service.example` | cloudflared using local config.yml |
