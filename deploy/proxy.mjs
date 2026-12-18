#!/usr/bin/env node
/**
 * Path-based reverse proxy in front of prod + beta Next.js slots.
 *
 * Cloudflare Tunnel keeps pointing at 127.0.0.1:3100 (this process).
 *   /beta  and /beta/*  → BETA_UPSTREAM  (default 127.0.0.1:3101)
 *   everything else     → PROD_UPSTREAM  (default 127.0.0.1:3102)
 *
 * Env:
 *   PROXY_HOST (default 127.0.0.1)
 *   PROXY_PORT (default 3100)
 *   PROD_UPSTREAM (default http://127.0.0.1:3102)
 *   BETA_UPSTREAM (default http://127.0.0.1:3101)
 *   BETA_PREFIX (default /beta)
 *   PUBLIC_HOST (optional fallback when the inbound Host is loopback),
 *     e.g. sc-org-tools.rabbiteatter.app
 */
import http from "node:http";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { URL } from "node:url";

const HOST = process.env.PROXY_HOST?.trim() || "127.0.0.1";
const PORT = Number(process.env.PROXY_PORT || 3100);
const PROD = process.env.PROD_UPSTREAM?.trim() || "http://127.0.0.1:3102";
const BETA = process.env.BETA_UPSTREAM?.trim() || "http://127.0.0.1:3101";
const PREFIX = (process.env.BETA_PREFIX?.trim() || "/beta").replace(/\/$/, "") || "/beta";
const PUBLIC_HOST =
  process.env.PUBLIC_HOST?.trim() || "sc-org-tools.rabbiteatter.app";

function pickUpstream(pathname) {
  if (pathname === PREFIX || pathname.startsWith(`${PREFIX}/`)) return BETA;
  return PROD;
}

function headerValue(value) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** True when Host / X-Forwarded-Host is a local upstream bind, not the public site. */
function isLoopbackHost(value) {
  const host = headerValue(value).toLowerCase().split(":")[0];
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

/**
 * Public hostname for Next.js (Server Actions CSRF compares Origin to
 * X-Forwarded-Host). Prefer inbound X-Forwarded-Host / Host from Cloudflare;
 * never forward the loopback upstream host as the public host.
 */
function publicForwardedHost(clientReq) {
  const forwarded = headerValue(clientReq.headers["x-forwarded-host"]);
  if (forwarded && !isLoopbackHost(forwarded)) return forwarded;
  const host = headerValue(clientReq.headers.host);
  if (host && !isLoopbackHost(host)) return host;
  return PUBLIC_HOST;
}

function proxy(clientReq, clientRes) {
  const pathname = clientReq.url?.split("?")[0] || "/";
  const upstreamBase = pickUpstream(pathname);
  let target;
  try {
    target = new URL(clientReq.url || "/", upstreamBase);
  } catch {
    clientRes.writeHead(400).end("Bad request");
    return;
  }

  const isHttps = target.protocol === "https:";
  const lib = isHttps ? httpsRequest : httpRequest;
  const headers = { ...clientReq.headers };
  // Upstream connection Host is the loopback app; public identity goes in
  // X-Forwarded-* so Next Server Actions match Origin (public hostname).
  headers.host = target.host;
  headers["x-forwarded-host"] = publicForwardedHost(clientReq);
  if (!headerValue(headers["x-forwarded-proto"])) {
    headers["x-forwarded-proto"] = "https";
  }
  // Drop hop-by-hop headers that confuse Node's client.
  delete headers.connection;
  delete headers["proxy-connection"];
  delete headers["keep-alive"];
  delete headers["transfer-encoding"];
  delete headers.upgrade;

  const upstreamReq = lib(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (isHttps ? 443 : 80),
      path: `${target.pathname}${target.search}`,
      method: clientReq.method,
      headers,
    },
    (upstreamRes) => {
      clientRes.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(clientRes);
    },
  );

  upstreamReq.on("error", (err) => {
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    }
    clientRes.end(`Bad gateway (${upstreamBase}): ${err.message}`);
  });

  clientReq.pipe(upstreamReq);
}

const server = http.createServer(proxy);
server.listen(PORT, HOST, () => {
  console.log(
    `sc-org-tools proxy listening on http://${HOST}:${PORT} — ${PREFIX}* → ${BETA}, * → ${PROD}`,
  );
});
