/**
 * Load a citizen’s public organisations from RSI in the static preview.
 * Goes through the local preview server’s `/rsi-proxy` (see serve-preview.mjs);
 * GitHub Pages has no proxy, so the fetch fails there and the UI stays empty.
 */
import type { AccountOrg } from "@/lib/auth/account-types";
import { HANDLE_PATTERN, parseOrganizations } from "@/lib/rsi/parse";

const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

export type PreviewOrgsResult =
  | { ok: true; orgs: AccountOrg[] }
  | { ok: false; error: string };

function proxyUrl(handle: string): string {
  const path = `/rsi-proxy/citizens/${encodeURIComponent(handle)}/organizations`;
  return `${BASE_PATH}${path}`;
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

export async function fetchPreviewCitizenOrgs(
  handleRaw: string,
  configuredSid: string | null = null,
): Promise<PreviewOrgsResult> {
  const handle = handleRaw.trim();
  if (!HANDLE_PATTERN.test(handle)) {
    return { ok: false, error: "Invalid RSI handle." };
  }
  try {
    const response = await fetch(proxyUrl(handle), {
      cache: "no-store",
      headers: { Accept: "text/html" },
    });
    if (response.status === 404) {
      return { ok: false, error: "RSI has no citizen with that handle." };
    }
    if (!response.ok) {
      return {
        ok: false,
        error:
          "Could not load organisations from RSI (preview proxy unavailable or RSI blocked the request).",
      };
    }
    const html = await response.text();
    return { ok: true, orgs: toAccountOrgs(html, configuredSid) };
  } catch {
    return {
      ok: false,
      error:
        "Could not reach RSI from this preview. Use the local preview server or the full app.",
    };
  }
}
