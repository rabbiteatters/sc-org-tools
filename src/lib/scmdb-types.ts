import type { CatalogSource } from "./craft-catalog-types";

export type ScmdbRelatedRef = {
  id: string;
  name: string;
};

export type ScmdbMission = {
  id: string;
  title: string;
  description: string | null;
  missionGiver: string | null;
  kind: string;
  factionId: string | null;
  factionName: string | null;
  minRep: number | null;
  minStandingName: string | null;
  maxRep: number | null;
  maxStandingName: string | null;
  /** True when wiki standing is missing or a PLACEHOLDER sentinel. */
  repRequirementUnknown: boolean;
  illegal: boolean;
  hasCombat: boolean;
  hasHauling: boolean;
  hasBlueprints: boolean;
  rewardScope: string | null;
  rewardMin: number | null;
  rewardCurrency: string | null;
  webUrl: string | null;
  relatedBlueprints: ScmdbRelatedRef[];
};

export type ScmdbBlueprintMaterial = {
  materialName: string;
  quantityPerCraft: number;
};

export type ScmdbBlueprint = {
  id: string;
  name: string;
  kind: "blueprint" | "wikelo";
  description: string | null;
  typeLabel: string | null;
  craftTimeLabel: string | null;
  availableByDefault: boolean | null;
  unlockingMissionsCount: number;
  materials: ScmdbBlueprintMaterial[];
  webUrl: string | null;
  relatedMissions: ScmdbRelatedRef[];
};

export type ScmdbCatalogPayload = {
  missions: ScmdbMission[];
  blueprints: ScmdbBlueprint[];
  source: CatalogSource;
  fetchedAt: string | null;
  statusMessage: string;
  counts: {
    missions: number;
    blueprints: number;
    linkedPairs: number;
  };
  kinds: string[];
  givers: string[];
};

export type CrewEligibilityStatus =
  | "eligible"
  | "short"
  | "no_standing"
  | "unknown";

export type CrewMissionEligibility = {
  crewmateId: string;
  crewmateName: string;
  callsign: string | null;
  status: CrewEligibilityStatus;
  repValue: number | null;
  standingLabel: string | null;
  requiredRep: number | null;
  shortfall: number | null;
  note: string;
};
