import type { PatchSignal, WipeConfidence } from "./game-version-types";

/**
 * Curated wipe / home-location signals keyed by live version string (full or
 * short). Prefer full SCMDB-style keys when known. Null wipe = unknown.
 *
 * There is no reliable public API for wipe or home-location resets; this table
 * is the primary structured source, with major-version heuristics as fallback.
 */
const CURATED: Record<string, PatchSignal> = {
  // Current live at ship time — no wipe; home locations unchanged.
  "4.10.3-live.13220821": {
    wipe: false,
    wipeConfidence: "known",
    homeAfter: null,
    notes: "Hotfix-class live build; no inventory wipe.",
  },
  "4.10.3": {
    wipe: false,
    wipeConfidence: "known",
    homeAfter: null,
    notes: "Hotfix-class live build; no inventory wipe.",
  },
};

function shortOf(version: string): string {
  const match = version.trim().match(/^(\d+\.\d+(?:\.\d+)?)/);
  return match?.[1] ?? version.trim();
}

function majorOf(version: string): string | null {
  const match = version.trim().match(/^(\d+)\./);
  return match?.[1] ?? null;
}

function lookup(version: string): PatchSignal | null {
  const key = version.trim();
  if (!key) return null;
  return CURATED[key] ?? CURATED[shortOf(key)] ?? null;
}

/**
 * Resolve wipe + home signals for a transition from → to.
 * Major-version bumps are wipe-likely even when the destination build has a
 * curated "no wipe" row (that row describes the build itself, not the jump).
 * Same-major curated rows still win for hotfixes.
 */
export function resolvePatchSignal(
  fromVersion: string | null,
  toVersion: string,
): PatchSignal {
  const fromMajor = fromVersion ? majorOf(fromVersion) : null;
  const toMajor = majorOf(toVersion);
  if (fromMajor && toMajor && fromMajor !== toMajor) {
    const known = lookup(toVersion);
    return {
      wipe: true,
      wipeConfidence: "heuristic",
      homeAfter: known?.homeAfter ?? null,
      notes:
        known?.notes ??
        `Major version change ${fromMajor}.x → ${toMajor}.x — wipe likely; confirm against patch notes.`,
    };
  }

  const known = lookup(toVersion);
  if (known) {
    return { ...known };
  }

  return {
    wipe: null,
    wipeConfidence: "unknown" as WipeConfidence,
    homeAfter: null,
    notes:
      "No curated wipe/home signal for this build. Confirm against official patch notes.",
  };
}

/** Test helper / docs: list curated keys. */
export function curatedPatchSignalKeys(): string[] {
  return Object.keys(CURATED).sort();
}
