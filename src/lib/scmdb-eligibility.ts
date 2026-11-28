import type {
  Crewmate,
  CrewmateReputation,
} from "./faction-types";
import type {
  CrewEligibilityStatus,
  CrewMissionEligibility,
  ScmdbBlueprint,
  ScmdbBlueprintMaterial,
  ScmdbMission,
} from "./scmdb-types";

export type MaterialNeedRow = {
  materialName: string;
  needed: number;
  available: number;
  missing: number;
};

/** Shared org inventory craft math (same keys as /craft). */
export function blueprintMaterialNeeds(
  materials: ScmdbBlueprintMaterial[],
  availableByMaterial: Record<string, number>,
  quantity = 1,
): MaterialNeedRow[] {
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  return materials.map((mat) => {
    const needed = mat.quantityPerCraft * qty;
    const available =
      availableByMaterial[mat.materialName.toLowerCase()] ?? 0;
    return {
      materialName: mat.materialName,
      needed,
      available,
      missing: Math.max(0, needed - available),
    };
  });
}

export function canCraftFromNeeds(needs: MaterialNeedRow[]): boolean {
  return needs.length > 0 && needs.every((row) => row.missing === 0);
}

function statusNote(
  status: CrewEligibilityStatus,
  requiredRep: number | null,
  shortfall: number | null,
): string {
  switch (status) {
    case "eligible":
      return "Meets reputation requirement";
    case "short":
      return shortfall != null && requiredRep != null
        ? `Short by ${Math.ceil(shortfall)} (needs ${Math.round(requiredRep)})`
        : "Below required reputation";
    case "no_standing":
      return "No standing logged for this faction";
    case "unknown":
      return "Requirement unknown — cannot confirm eligibility";
    default:
      return "";
  }
}

/** Per-crewmate eligibility for a mission using the shared /rep ledger. */
export function missionCrewEligibility(
  mission: ScmdbMission,
  crewmates: Crewmate[],
  reputations: CrewmateReputation[],
): CrewMissionEligibility[] {
  const requiredRep = mission.repRequirementUnknown ? null : mission.minRep;
  const factionId = mission.factionId;

  return crewmates.map((crewmate) => {
    const row =
      factionId == null
        ? null
        : (reputations.find(
            (entry) =>
              entry.crewmate_id === crewmate.id &&
              entry.faction_id === factionId,
          ) ?? null);

    let status: CrewEligibilityStatus;
    let shortfall: number | null = null;

    if (!factionId) {
      status = "unknown";
    } else if (mission.repRequirementUnknown || requiredRep == null) {
      status = "unknown";
    } else if (!row) {
      status = "no_standing";
    } else if (row.rep_value >= requiredRep) {
      status = "eligible";
    } else {
      status = "short";
      shortfall = requiredRep - row.rep_value;
    }

    return {
      crewmateId: crewmate.id,
      crewmateName: crewmate.name,
      callsign: crewmate.callsign,
      status,
      repValue: row ? row.rep_value : null,
      standingLabel: row?.standing_label ?? null,
      requiredRep,
      shortfall,
      note: statusNote(status, requiredRep, shortfall),
    };
  });
}

/**
 * Crewmates who can unlock / access a blueprint via related mission rep gates.
 * Inventory readiness is org-shared (see blueprintMaterialNeeds) — not per crewmate.
 */
export function blueprintUnlockCrewEligibility(
  blueprint: ScmdbBlueprint,
  relatedMissions: ScmdbMission[],
  crewmates: Crewmate[],
  reputations: CrewmateReputation[],
): {
  mode: "default" | "missions" | "unknown";
  missions: { mission: ScmdbMission; crew: CrewMissionEligibility[] }[];
  anyEligible: CrewMissionEligibility[];
} {
  if (blueprint.availableByDefault) {
    return { mode: "default", missions: [], anyEligible: [] };
  }

  const linked = relatedMissions.filter((mission) =>
    blueprint.relatedMissions.some((ref) => ref.id === mission.id),
  );

  if (linked.length === 0) {
    return { mode: "unknown", missions: [], anyEligible: [] };
  }

  const missions = linked.map((mission) => ({
    mission,
    crew: missionCrewEligibility(mission, crewmates, reputations),
  }));

  const byCrew = new Map<string, CrewMissionEligibility>();
  for (const entry of missions) {
    for (const crew of entry.crew) {
      const prev = byCrew.get(crew.crewmateId);
      if (!prev) {
        byCrew.set(crew.crewmateId, crew);
        continue;
      }
      // Prefer eligible over others; keep the best status across unlock missions.
      const rank = (status: CrewEligibilityStatus) =>
        status === "eligible"
          ? 3
          : status === "short"
            ? 2
            : status === "no_standing"
              ? 1
              : 0;
      if (rank(crew.status) > rank(prev.status)) {
        byCrew.set(crew.crewmateId, crew);
      }
    }
  }

  return {
    mode: "missions",
    missions,
    anyEligible: [...byCrew.values()].sort((a, b) =>
      a.crewmateName.localeCompare(b.crewmateName),
    ),
  };
}
