/**
 * Load a citizen’s public organisations from RSI in the static preview.
 *
 * Always tries for the verified handle, in order:
 * 1. Same-origin `/rsi-proxy` (local `serve-preview.mjs`)
 * 2. Direct request to robertsspaceindustries.com (works only if CORS allows)
 * 3. Optional public CORS relay (static hosts like GitHub Pages)
 */
import type { AccountOrg } from "@/lib/auth/account-types";
import { HANDLE_PATTERN, parseOrganizations } from "@/lib/rsi/parse";

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
const RSI_ORIGIN = (
  process.env.NEXT_PUBLIC_RSI_BASE_URL?.trim() || "https://robertsspaceindustries.com"
).replace(/\/+$/, "");

/** Optional prefix; `{url}` is replaced with the encoded RSI URL. Empty disables relay. */
const CORS_RELAY = (process.env.NEXT_PUBLIC_RSI_CORS_RELAY ?? "").trim();

const FETCH_TIMEOUT_MS = 12_000;

export type PreviewOrgsResult =
  | { ok: true; orgs: AccountOrg[] }
  | { ok: false; error: string };

function proxyUrl(handle: string): string {
  return `${BASE_PATH}/rsi-proxy/citizens/${encodeURIComponent(handle)}/organizations`;
}

function rsiUrl(handle: string): string {
  return `${RSI_ORIGIN}/citizens/${encodeURIComponent(handle)}/organizations`;
}

function relayUrl(target: string): string | null {
  if (!CORS_RELAY) return null;
  if (!CORS_RELAY.includes("{url}")) return `${CORS_RELAY}${encodeURIComponent(target)}`;
  return CORS_RELAY.replaceAll("{url}", encodeURIComponent(target));
}

function looksLikeRsiOrgsHtml(html: string): boolean {
  return (
    /box-content\s+org\b/i.test(html) ||
    /orgs-content/i.test(html) ||
    /Spectrum Identification \(SID\)/i.test(html)
  );
}

/** Map RSI rows to account orgs; `configuredSid` marks the app/guest org when set. */
export function toAccountOrgs(
  html: string,
  configuredSid: string | null = null,
): AccountOrg[] {
  const configured = configuredSid?.trim().toUpperCase() || null;
  return parseOrganizations(html)
    .filter((org) => org.sid)
    .map((org) => {
      const sid = org.sid!.toUpperCase();
      return {
        sid,
        name: org.name,
        rank: org.rank,
        main: org.main,
        configured: Boolean(configured && sid === configured),
      };
    });
}

type Attempt =
  | { kind: "ok"; html: string }
  | { kind: "not_found" }
  | { kind: "skip"; reason: string };

async function readHtml(url: string): Promise<Attempt> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const html = await response.text();
    if (response.status === 404) {
      // Same-origin preview 404 pages are not RSI — try the next source.
      if (!looksLikeRsiOrgsHtml(html)) return { kind: "skip", reason: "not rsi html" };
      return { kind: "not_found" };
    }
    if (!response.ok) return { kind: "skip", reason: `http ${response.status}` };
    if (!looksLikeRsiOrgsHtml(html)) return { kind: "skip", reason: "not rsi html" };
    return { kind: "ok", html };
  } catch {
    return { kind: "skip", reason: "network" };
  }
}

/**
 * Fetch organisations for a verified RSI handle from the public citizen page.
 * Tries local proxy, then direct RSI, then an optional CORS relay.
 */
export async function fetchPreviewCitizenOrgs(
  handleRaw: string,
  configuredSid: string | null = null,
): Promise<PreviewOrgsResult> {
  const handle = handleRaw.trim();
  if (!HANDLE_PATTERN.test(handle)) {
    return { ok: false, error: "Invalid RSI handle." };
  }

  const target = rsiUrl(handle);
  const urls = [proxyUrl(handle), target];
  const relay = relayUrl(target);
  if (relay) urls.push(relay);

  let sawNotFound = false;
  for (const url of urls) {
    const attempt = await readHtml(url);
    if (attempt.kind === "ok") {
      return { ok: true, orgs: toAccountOrgs(attempt.html, configuredSid) };
    }
    if (attempt.kind === "not_found") sawNotFound = true;
  }

  if (sawNotFound) {
    return { ok: false, error: "RSI has no citizen with that handle." };
  }
  return {
    ok: false,
    error:
      "Could not load organisations from RSI for this handle. Check the handle is public, or retry.",
  };
}
