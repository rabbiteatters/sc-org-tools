import type { FactionInfo } from "./faction-types";

/** Client-safe unlock lookup (no fetch / Node deps). */
export function unlockRepForKind(
  faction: FactionInfo,
  missionKind: string,
): number | null {
  const match = faction.missionKinds.find(
    (entry) => entry.kind.toLowerCase() === missionKind.toLowerCase(),
  );
  return match ? match.unlockRep : null;
}
