import { paths } from "@/lib/app-paths";
import { betaHref } from "@/lib/channel";

/** Normalize invite codes for lookup / URLs (trim + uppercase). */
export function normalizeBetaCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * App-relative invite path (`/invite/CODE`).
 * Use with next/link; for raw `<a href>` prefer `betaInviteHref`.
 */
export function invitePath(code: string): string {
  return paths.invite(normalizeBetaCode(code));
}

/**
 * Public shareable invite path on the beta slot (`/beta/invite/CODE`).
 * Works from both prod and beta chrome — always lands under `/beta`.
 */
export function betaInviteHref(code: string): string {
  return betaHref(invitePath(code));
}

/** True when a pathname is the beta invite redeem route (basePath-aware). */
export function isBetaInvitePathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const stripped = pathname.replace(/^\/beta(?=\/|$)/, "") || "/";
  return stripped === "/invite" || stripped.startsWith("/invite/");
}
