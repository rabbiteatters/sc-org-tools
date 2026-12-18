import {
  assetPath,
  BRAND_ICON_HERO_SRC,
  BRAND_ICON_NAV_SRC,
} from "@/lib/asset-path";

type BrandMarkSize = "nav" | "hero";

const SIZE_PX: Record<BrandMarkSize, number> = {
  nav: 32,
  hero: 96,
};

const SRC: Record<BrandMarkSize, string> = {
  nav: BRAND_ICON_NAV_SRC,
  hero: BRAND_ICON_HERO_SRC,
};

/**
 * Circular SC Org Tools mascot mark for header / landing brand lockups.
 * Decorative next to the wordmark — empty alt; parent supplies accessible name.
 */
export function BrandMark({
  size = "nav",
  className,
}: {
  size?: BrandMarkSize;
  className?: string;
}) {
  const px = SIZE_PX[size];
  const classes = ["brand-mark", `brand-mark-${size}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    // eslint-disable-next-line @next/next/no-img-element -- public PNG; assetPath handles basePath
    <img
      className={classes}
      src={assetPath(SRC[size])}
      alt=""
      width={px}
      height={px}
      decoding="async"
      draggable={false}
    />
  );
}
