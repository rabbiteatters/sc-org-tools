/**
 * Live channel helpers (prod vs beta).
 *
 * Beta builds set NEXT_PUBLIC_BASE_PATH=/beta (and usually NEXT_PUBLIC_CHANNEL=beta).
 * Next Link / usePathname already strip basePath; these helpers are for cookies,
 * absolute redirects, and chrome that must know which slot is running.
 */

function normalizeBasePath(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "/") return "";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash.replace(/\/$/, "");
}

/** Mount path for this build (`""` for prod, `"/beta"` for the beta slot). */
export function appBasePath(): string {
  return normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
}

/** True when this process is the beta test slot. */
export function isBetaChannel(): boolean {
  if (process.env.NEXT_PUBLIC_CHANNEL?.trim().toLowerCase() === "beta") return true;
  return appBasePath() === "/beta";
}

/**
 * Prefix an app-relative path with the channel basePath.
 * Paths are expected to start with `/` (same style as app-paths).
 */
export function withBasePath(path: string): string {
  const base = appBasePath();
  if (!path || path === "/") return base || "/";
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

/** Cookie Path attribute — scopes beta sessions away from prod. */
export function cookiePath(): string {
  return appBasePath() || "/";
}

/** Absolute URL on this channel (includes basePath when beta). */
export function channelUrl(path: string, origin: string): URL {
  return new URL(withBasePath(path), origin);
}

/**
 * Prefix for raw `<a href>` and `fetch()` paths.
 * Do **not** use with `next/link` / `router.push` — those already add basePath.
 */
export function hrefPath(path: string): string {
  return withBasePath(path);
}

/** Absolute path on the stable (prod) slot — never prefixed with `/beta`. */
export function prodHref(path = "/"): string {
  if (!path || path === "/") return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

/** Absolute path on the beta slot (always under `/beta`). */
export function betaHref(path = "/"): string {
  if (!path || path === "/") return "/beta";
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (normalized === "/beta" || normalized.startsWith("/beta/")) return normalized;
  return `/beta${normalized}`;
}
