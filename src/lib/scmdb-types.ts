import type { CatalogSource } from "./craft-catalog-types";

export type ScmdbRelatedRef = {
  id: string;
  name: string;
};

/** Mission card tags aligned with SCMDB browse chips. */
export type ScmdbMissionTag =
  | "ILLEGAL"
  | "LOCKOUT"
  | "BOARD"
  | "CHAIN"
  | "UNIQUE"
  | "STARTER"
  | "SOLO";

export type ScmdbMission = {
  id: string;
  /** Raw Wiki / source title before merge placeholders. */
  title: string;
  /** Browse title (may use [DESTINATION] / [LOCATION] / [TARGET] style). */
  displayTitle: string;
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
  hasChain: boolean;
  onceOnly: boolean;
  systems: string[];
  tags: ScmdbMissionTag[];
  rewardScope: string | null;
  rewardMin: number | null;
  rewardCurrency: string | null;
  /** Primary payout shown on cards (aUEC). */
  rewardAuec: number | null;
  /** Base reputation XP when known (Wiki reputation_amount or SCMDB pool). */
  baseXp: number | null;
  /** Max party size when published. */
  partyMax: number | null;
  /** Cargo / hauling hint e.g. "3 SCU" when hauling_summary exists. */
  cargoHint: string | null;
  /** How many similar contracts were merged into this card. */
  mergeCount: number;
  /** Total concrete mission rows represented (variants + merges). */
  instanceCount: number;
  debugName: string | null;
  webUrl: string | null;
  relatedBlueprints: ScmdbRelatedRef[];
  /** Member mission ids folded into this card (for detail / eligibility). */
  memberIds: string[];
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
  attribution: string;
  scmdbVersion: string | null;
  counts: {
    missions: number;
    missionRows: number;
    blueprints: number;
    linkedPairs: number;
  };
  kinds: string[];
  givers: string[];
  systems: string[];
  tags: ScmdbMissionTag[];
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
