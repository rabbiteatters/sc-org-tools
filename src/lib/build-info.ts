import { isBetaChannel } from "@/lib/channel";

/**
 * Build stamp baked in at `next build` via NEXT_PUBLIC_BUILD_SHA
 * (next.config resolves git HEAD / GITHUB_SHA when unset).
 */
export function buildSha(): string {
  const raw = (process.env.NEXT_PUBLIC_BUILD_SHA ?? "").trim();
  if (!raw) return "unknown";
  return raw.slice(0, 7);
}

/** Channel label for chrome: beta | prod | preview. */
export function buildChannelLabel(): string {
  if (process.env.NEXT_PUBLIC_PREVIEW === "1") return "preview";
  return isBetaChannel() ? "beta" : "prod";
}

/** Short display string, e.g. `beta · 149fef6`. */
export function buildIdLabel(): string {
  return `${buildChannelLabel()} · ${buildSha()}`;
}
