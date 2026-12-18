/**
 * Prefix a `public/` path when the build sets `NEXT_PUBLIC_BASE_PATH`
 * (beta `/beta`, static preview `/sc-org-tools`).
 *
 * Use for raw `<img src>` / `fetch` — not for `next/link` or `router.push`.
 */
export function assetPath(path: string): string {
  const raw = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim();
  const base =
    !raw || raw === "/"
      ? ""
      : (raw.startsWith("/") ? raw : `/${raw}`).replace(/\/$/, "");
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

/** Circular Star Citizen Tools mascot (full source under `public/brand/`). */
export const BRAND_ICON_SRC = "/brand/star-citizen-tools-app-icon.png";

/** Crisp mid-size for chrome / header (same artwork). */
export const BRAND_ICON_NAV_SRC = "/icon-192.png";

/** Larger mark for landing hero (same artwork). */
export const BRAND_ICON_HERO_SRC = "/icon-512.png";
