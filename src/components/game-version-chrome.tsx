import { GameVersionBadge } from "./game-version-badge";
import {
  FALLBACK_LIVE_VERSION,
  FALLBACK_SHORT_VERSION,
} from "@/lib/game-version-fallback";
import type { LiveGameVersion } from "@/lib/game-version-types";
import { PreviewGameVersionChrome } from "./preview-game-version-chrome";

const PREVIEW = process.env.NEXT_PUBLIC_PREVIEW === "1";

function fallbackLive(): LiveGameVersion {
  return {
    version: FALLBACK_LIVE_VERSION,
    shortVersion: FALLBACK_SHORT_VERSION,
    channel: "live",
    source: "fallback",
    fetchedAt: new Date(0).toISOString(),
    statusMessage: `Bundled fallback (${FALLBACK_LIVE_VERSION}).`,
  };
}

/**
 * Server chrome for live SC version: footer badge + optional patch banner.
 * Static preview uses a client chrome that hits the same public version feeds
 * and stores acknowledgement in localStorage.
 */
export async function GameVersionChrome({
  placement,
}: {
  placement: "banner" | "footer";
}) {
  if (PREVIEW) {
    return <PreviewGameVersionChrome placement={placement} />;
  }

  try {
    const { getGameVersionStatus } = await import("@/lib/game-version");
    const status = await getGameVersionStatus();
    if (placement === "banner") {
      if (!status.updateAvailable || !status.pending) return null;
      const { PatchUpdateBanner } = await import("./patch-update-banner");
      return (
        <PatchUpdateBanner
          pending={status.pending}
          lostReport={status.lostReport ?? status.inventorySnapshot}
          canManage={status.canManage}
        />
      );
    }
    return (
      <GameVersionBadge
        live={status.live}
        updateAvailable={status.updateAvailable}
      />
    );
  } catch {
    if (placement === "footer") {
      return <GameVersionBadge live={fallbackLive()} />;
    }
    return null;
  }
}
