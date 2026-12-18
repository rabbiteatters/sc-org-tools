import type { LiveGameVersion } from "@/lib/game-version-types";

type GameVersionBadgeProps = {
  live: LiveGameVersion;
  updateAvailable?: boolean;
};

/** Compact live build label for the site footer. */
export function GameVersionBadge({
  live,
  updateAvailable = false,
}: GameVersionBadgeProps) {
  const label = live.shortVersion || live.version;
  const title = [
    live.version,
    live.channel !== "unknown" ? live.channel : null,
    live.statusMessage,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <p className="game-version-badge" data-testid="game-version-badge" title={title}>
      <span className="game-version-label">SC</span>{" "}
      <span className="game-version-value">{label}</span>
      {live.channel === "ptu" ? (
        <span className="game-version-channel"> PTU</span>
      ) : null}
      {updateAvailable ? (
        <span className="game-version-update" data-testid="game-version-update-dot">
          {" "}
          · update
        </span>
      ) : null}
    </p>
  );
}
