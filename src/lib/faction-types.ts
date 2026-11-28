export type FactionStanding = {
  name: string;
  displayName: string;
  minReputation: number;
};

export type FactionMissionKind = {
  kind: string;
  /** Lowest min_standing reputation seen for this kind on this faction. */
  unlockRep: number;
  missionCount: number;
};

export type FactionInfo = {
  id: string;
  name: string;
  factionType: string | null;
  lawful: boolean | null;
  area: string | null;
  focus: string | null;
  description: string | null;
  hasReputation: boolean;
  standings: FactionStanding[];
  missionKinds: FactionMissionKind[];
  source: "live" | "seed";
};

export type FactionCatalogSource = "live" | "cached" | "fallback";

export type FactionCatalogPayload = {
  factions: FactionInfo[];
  missionKinds: string[];
  source: FactionCatalogSource;
  fetchedAt: string | null;
  statusMessage: string;
  counts: {
    factions: number;
    withMissions: number;
  };
};

export type Crewmate = {
  id: string;
  name: string;
  callsign: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CrewmateReputation = {
  id: string;
  crewmate_id: string;
  faction_id: string;
  faction_name: string;
  rep_value: number;
  standing_label: string | null;
  notes: string | null;
  updated_at: string;
  created_at: string;
  crewmate_name?: string;
  crewmate_callsign?: string | null;
};

export type CrewmateInput = {
  name: string;
  callsign?: string;
  notes?: string;
};

export type ReputationInput = {
  crewmateId: string;
  factionId: string;
  factionName: string;
  repValue: number;
  standingLabel?: string;
  notes?: string;
};

export type ReputationQuery = {
  factionId?: string;
  missionKind?: string;
  minRep?: number;
};
