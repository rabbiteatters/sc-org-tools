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

/** Strip optional `/beta` basePath so gate checks match app-relative paths. */
export function stripBetaBasePath(pathname: string): string {
  return pathname.replace(/^\/beta(?=\/|$)/, "") || "/";
}

/** True when a pathname is the beta invite redeem route (basePath-aware). */
export function isBetaInvitePathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const stripped = stripBetaBasePath(pathname);
  return stripped === "/invite" || stripped.startsWith("/invite/");
}

/** Account chrome that must open even when beta tools are locked. */
export function isBetaAccountPathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const stripped = stripBetaBasePath(pathname);
  if (stripped === "/profile" || stripped.startsWith("/profile/")) return true;
  if (stripped === "/settings" || stripped.startsWith("/settings/")) return true;
  return false;
}

/**
 * Paths guests may open on the beta slot without a grant.
 * Includes Profile/Settings so account menu links and redeem always work.
 * Everything else requires Discord sign-in + owner/grant (or the locked redeem UI).
 */
export function isBetaGuestAllowedPathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const stripped = stripBetaBasePath(pathname);
  if (stripped === "/" || stripped === "") return true;
  if (isBetaAccountPathname(stripped)) return true;
  return isBetaInvitePathname(stripped);
}

/**
 * Paths signed-in users may open without a beta grant.
 * Profile/settings stay reachable so redeem, theme, and account chrome work
 * (account menu Profile must not hit the lock forever).
 */
export function isBetaSignedInExemptPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  if (isBetaAccountPathname(pathname)) return true;
  return isBetaInvitePathname(pathname);
}
