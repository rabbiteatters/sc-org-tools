import {
  FALLBACK_LIVE_VERSION,
  FALLBACK_SHORT_VERSION,
} from "@/lib/game-version-fallback";
import type { LiveGameVersion } from "@/lib/game-version-types";
import { GameVersionBadge } from "./game-version-badge";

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
 * Failures stay quiet so a bad upstream never blanks the app shell.
 * Static preview skips DB/network and shows the bundled version only.
 */
export async function GameVersionChrome({
  placement,
}: {
  placement: "banner" | "footer";
}) {
  if (PREVIEW) {
    if (placement === "footer") {
      return <GameVersionBadge live={fallbackLive()} />;
    }
    return null;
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
