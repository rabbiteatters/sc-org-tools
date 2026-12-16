#!/usr/bin/env node
/**
 * Minimal static server for ./out that mimics GitHub Pages (basePath prefix,
 * directory index, 404.html). No dependencies.
 *
 *   node scripts/serve-preview.mjs [port] [basePath]
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "out",
);
const port = Number(process.argv[2] ?? process.env.PORT ?? 4173);
const basePath = (process.argv[3] ?? process.env.NEXT_PUBLIC_BASE_PATH ?? "/sc-org-tools").replace(/\/$/, "");

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

async function resolveFile(relative) {
  const target = path.join(root, relative);
  if (!target.startsWith(root)) return null;
  const info = await stat(target).catch(() => null);
  if (info?.isDirectory()) {
    const index = path.join(target, "index.html");
    return (await stat(index).catch(() => null)) ? index : null;
  }
  return info ? target : null;
}

const RSI_ORIGIN = (process.env.RSI_BASE_URL ?? "https://robertsspaceindustries.com").replace(
  /\/+$/,
  "",
);
const RSI_PROXY_PREFIX = `${basePath}/rsi-proxy`;

async function proxyRsi(request, response, rsiPath) {
  try {
    const upstream = await fetch(`${RSI_ORIGIN}${rsiPath}`, {
      redirect: "follow",
      headers: {
        "user-agent":
          request.headers["user-agent"] ||
          "sc-org-tools-preview/1.0 (+https://github.com/rabbiteatters/sc-org-tools)",
        accept: request.headers.accept || "text/html",
        "accept-language": "en",
      },
      signal: AbortSignal.timeout(15_000),
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(upstream.status, {
      "Content-Type": upstream.headers.get("content-type") || "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch (error) {
    response.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    response.end(`RSI proxy failed: ${error instanceof Error ? error.message : "error"}`);
  }
}

http
  .createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === RSI_PROXY_PREFIX || pathname.startsWith(`${RSI_PROXY_PREFIX}/`)) {
      const rsiPath = pathname.slice(RSI_PROXY_PREFIX.length) || "/";
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Method not allowed");
        return;
      }
      await proxyRsi(request, response, rsiPath);
      return;
    }

    let file = null;
    if (pathname === basePath || pathname.startsWith(`${basePath}/`)) {
      pathname = pathname.slice(basePath.length) || "/";
      file = await resolveFile(pathname.replace(/^\//, ""));
    }
    const status = file ? 200 : 404;
    file ??= path.join(root, "404.html");
    response.writeHead(status, {
      "Content-Type": types[path.extname(file)] ?? "application/octet-stream",
    });
    createReadStream(file).on("error", () => response.end()).pipe(response);
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Serving ./out at http://127.0.0.1:${port}${basePath}/`);
    console.log(`RSI proxy at http://127.0.0.1:${port}${RSI_PROXY_PREFIX}/…`);
  });
