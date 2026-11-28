import type { ScmdbMission, ScmdbMissionTag } from "./scmdb-types";

const PLACEHOLDER_TOKEN =
  /\[(?:DESTINATION|LOCATION|TARGET|TARGETNAME|SHIP|PICKUP\d*|DROPOFF\d*|REWARDVALUE[^\]]*)\]/gi;

/** True when a title is a usable browse label (not a raw loc-key token). */
export function isBrowseableTitle(title: string): boolean {
  const value = title.trim();
  if (!value) return false;
  // Raw localization / token leftovers from dumps, e.g. [Contractor|AssassinationTitle]
  if (value.includes("|")) return false;
  if (/^@[A-Za-z0-9_]+$/.test(value)) return false;
  if (/^\[[A-Za-z0-9_]+\]$/.test(value)) return false;
  const upper = value.toUpperCase();
  if (upper.includes("UNINITIALIZED") || upper.includes("DO_NOT_USE")) {
    return false;
  }
  if (upper.includes("PLACEHOLDER") || value.includes("<=") || value.includes("=>")) {
    return false;
  }
  return true;
}

/** Normalize titles so location/target variants can merge like SCMDB. */
export function normalizeMissionTitle(title: string): string {
  return title
    .replace(PLACEHOLDER_TOKEN, "[X]")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Prefer SCMDB-style bracket placeholders in the browse title. */
export function preferDisplayTitle(
  wikiTitle: string,
  scmdbTitle: string | null | undefined,
): string {
  const wiki = wikiTitle.trim();
  const scmdb = scmdbTitle?.trim() || "";
  const wikiOk = isBrowseableTitle(wiki);
  const scmdbOk = isBrowseableTitle(scmdb);
  if (scmdbOk && wikiOk) {
    const wikiHas = /\[[^\]]+\]/.test(wiki);
    const scmdbHas = /\[[^\]]+\]/.test(scmdb);
    if (scmdbHas && !wikiHas) return scmdb;
    if (scmdbHas && wikiHas) return scmdb;
    return wiki;
  }
  if (wikiOk) return wiki;
  if (scmdbOk) return scmdb;
  return wiki || scmdb;
}

export function deriveMissionTags(input: {
  illegal: boolean;
  hasChain: boolean;
  onceOnly: boolean;
  debugName: string | null;
  title: string;
  partyMax: number | null;
  rankIndex?: number | null;
}): ScmdbMissionTag[] {
  const tags: ScmdbMissionTag[] = [];
  const debug = input.debugName ?? "";
  const blob = `${debug} ${input.title}`;

  if (input.illegal) tags.push("ILLEGAL");
  if (/Lockout|EliminateAll|ElimAll/i.test(blob)) tags.push("LOCKOUT");
  if (/ShipHeist|Board(?:ing)?|Can'?t Escape/i.test(blob)) tags.push("BOARD");
  if (input.hasChain || /(?:^|_)Chain(?:_|$)/i.test(debug) || /\bCHAIN\b/i.test(blob)) {
    tags.push("CHAIN");
  }
  if (input.onceOnly) tags.push("UNIQUE");
  if (
    input.onceOnly &&
    (input.rankIndex === 0 || /Intro|_Starter|STARTER/i.test(blob))
  ) {
    tags.push("STARTER");
  }
  if (
    (input.partyMax != null && input.partyMax <= 1 && /Solo/i.test(debug)) ||
    /\bSOLO\b/i.test(blob)
  ) {
    tags.push("SOLO");
  }

  return [...new Set(tags)];
}

export function formatCargoHint(
  haulingSummary:
    | Array<{
        name?: string | null;
        min_amount?: number | null;
        max_amount?: number | null;
      }>
    | null
    | undefined,
): string | null {
  if (!haulingSummary?.length) return null;
  const amounts = haulingSummary.flatMap((row) => {
    const values = [row.min_amount, row.max_amount].filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value),
    );
    return values;
  });
  if (!amounts.length) return "Cargo";
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  if (min === max) return `${min} SCU`;
  return `${min}–${max} SCU`;
}

export function systemsLabel(systems: string[]): string {
  if (!systems.length) return "—";
  if (systems.length === 1) return systems[0];
  if (systems.length <= 3) return systems.join(" / ");
  return "Multi";
}

export function formatAuec(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return "—";
  return `${Math.round(value).toLocaleString("en-US")} aUEC`;
}

export function formatXp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

export function missionSearchHaystack(mission: ScmdbMission): string {
  return [
    mission.displayTitle,
    mission.title,
    mission.missionGiver,
    mission.factionName,
    mission.kind,
    mission.rewardScope,
    ...mission.systems,
    ...mission.tags,
    mission.debugName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** Merge key: similar title + primary system + giver/faction + kind. */
export function missionMergeKey(mission: ScmdbMission): string {
  const system = mission.systems[0] ?? "unknown";
  const giver =
    mission.missionGiver ?? mission.factionName ?? "unknown-giver";
  return [
    normalizeMissionTitle(mission.displayTitle || mission.title),
    system.toLowerCase(),
    giver.toLowerCase(),
    mission.kind.toLowerCase(),
  ].join("|");
}

export function mergeMissionGroup(group: ScmdbMission[]): ScmdbMission {
  const primary = [...group].sort((a, b) => {
    const rewardDiff = (b.rewardAuec ?? 0) - (a.rewardAuec ?? 0);
    if (rewardDiff !== 0) return rewardDiff;
    return a.title.localeCompare(b.title);
  })[0];

  const systems = [
    ...new Set(group.flatMap((row) => row.systems)),
  ].sort((a, b) => a.localeCompare(b));
  const tags = [
    ...new Set(group.flatMap((row) => row.tags)),
  ] as ScmdbMissionTag[];
  const relatedBlueprints = [
    ...new Map(
      group
        .flatMap((row) => row.relatedBlueprints)
        .map((ref) => [ref.id, ref] as const),
    ).values(),
  ];
  const memberIds = [
    ...new Set(group.flatMap((row) => [row.id, ...row.memberIds])),
  ];
  const instanceCount = group.reduce(
    (sum, row) => sum + Math.max(1, row.instanceCount),
    0,
  );
  const rewardAuec = group.reduce<number | null>((best, row) => {
    if (row.rewardAuec == null) return best;
    if (best == null) return row.rewardAuec;
    return Math.max(best, row.rewardAuec);
  }, null);
  const baseXp = group.reduce<number | null>((best, row) => {
    if (row.baseXp == null) return best;
    if (best == null) return row.baseXp;
    return Math.max(best, row.baseXp);
  }, null);
  const partyMax = group.reduce<number | null>((best, row) => {
    if (row.partyMax == null) return best;
    if (best == null) return row.partyMax;
    return Math.max(best, row.partyMax);
  }, null);

  return {
    ...primary,
    systems,
    tags,
    relatedBlueprints,
    memberIds,
    mergeCount: group.length,
    instanceCount,
    rewardAuec,
    rewardMin: rewardAuec ?? primary.rewardMin,
    baseXp,
    partyMax,
    hasBlueprints: group.some((row) => row.hasBlueprints) || relatedBlueprints.length > 0,
    hasChain: group.some((row) => row.hasChain),
    hasHauling: group.some((row) => row.hasHauling),
    hasCombat: group.some((row) => row.hasCombat),
    illegal: group.some((row) => row.illegal),
    cargoHint:
      group.map((row) => row.cargoHint).find(Boolean) ?? primary.cargoHint,
  };
}
