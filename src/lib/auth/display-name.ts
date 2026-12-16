/**
 * Public-facing name is the RSI handle. Discord is only a login / account link.
 */
export function displayName(options: {
  rsiHandle?: string | null;
  /** Used only when no RSI handle is set yet (e.g. right after Discord login). */
  fallback?: string | null;
}): string {
  const handle = options.rsiHandle?.trim();
  if (handle) return handle;
  const fallback = options.fallback?.trim();
  if (fallback) return fallback;
  return "Account";
}
