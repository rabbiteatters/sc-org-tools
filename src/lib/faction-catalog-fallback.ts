import type { FactionInfo } from "./faction-types";

const DEFAULT_STANDINGS = [
  { name: "Neutral", displayName: "Neutral", minReputation: 0 },
  { name: "Friendly", displayName: "Friendly", minReputation: 800 },
  { name: "Allied", displayName: "Allied", minReputation: 2200 },
  { name: "Trusted", displayName: "Trusted", minReputation: 5800 },
  { name: "Honored", displayName: "Honored", minReputation: 15000 },
  { name: "Exalted", displayName: "Exalted", minReputation: 38000 },
];

function seed(
  id: string,
  name: string,
  opts: {
    factionType?: string;
    lawful?: boolean;
    area?: string;
    focus?: string;
    description?: string;
    kinds?: { kind: string; unlockRep?: number }[];
    standings?: typeof DEFAULT_STANDINGS;
  } = {},
): FactionInfo {
  return {
    id,
    name,
    factionType: opts.factionType ?? "Lawful",
    lawful: opts.lawful ?? true,
    area: opts.area ?? null,
    focus: opts.focus ?? null,
    description: opts.description ?? null,
    hasReputation: true,
    standings: opts.standings ?? DEFAULT_STANDINGS,
    missionKinds: (opts.kinds ?? []).map((entry) => ({
      kind: entry.kind,
      unlockRep: entry.unlockRep ?? 0,
      missionCount: 1,
    })),
    source: "seed",
  };
}

/** Bundled major mission orgs / factions crewmates care about. */
export const FALLBACK_FACTIONS: FactionInfo[] = [
  seed("seed-bounty-hunters-guild", "Bounty Hunters Guild", {
    focus: "Bounty hunting certifications",
    kinds: [{ kind: "Bounty Hunter", unlockRep: 0 }],
  }),
  seed("seed-cdf", "Civilian Defense Force", {
    focus: "Stanton defense contracts",
    kinds: [
      { kind: "Mercenary", unlockRep: 0 },
      { kind: "Bounty Hunter", unlockRep: 800 },
    ],
  }),
  seed("seed-cfp", "Citizens For Prosperity", {
    area: "Pyro",
    focus: "Settlement security & logistics",
    kinds: [
      { kind: "Mercenary", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-headhunters", "Headhunters", {
    factionType: "Unlawful",
    lawful: false,
    area: "Pyro",
    focus: "Piracy, racketeering, salvage",
    kinds: [
      { kind: "Salvage", unlockRep: 0 },
      { kind: "Mercenary", unlockRep: 800 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-microtech", "microTech", {
    area: "microTech",
    focus: "Corporate security & bounty work",
    kinds: [{ kind: "Bounty Hunter", unlockRep: 0 }],
  }),
  seed("seed-hurston", "Hurston Dynamics", {
    area: "Hurston",
    focus: "Corporate security",
    kinds: [
      { kind: "Bounty Hunter", unlockRep: 0 },
      { kind: "Mercenary", unlockRep: 800 },
    ],
  }),
  seed("seed-arccorp", "ArcCorp", {
    area: "ArcCorp",
    focus: "Corporate contracts",
    kinds: [{ kind: "Bounty Hunter", unlockRep: 0 }],
  }),
  seed("seed-crusader", "Crusader Industries", {
    area: "Crusader",
    focus: "Security & logistics",
    kinds: [
      { kind: "Bounty Hunter", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-covalex", "Covalex", {
    focus: "Hauling & freight",
    kinds: [
      { kind: "Delivery", unlockRep: 0 },
      { kind: "Hauling", unlockRep: 0 },
    ],
  }),
  seed("seed-red-wind", "Red Wind Linehaul", {
    focus: "Freight contracts",
    kinds: [
      { kind: "Hauling", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-udm", "Unified Distribution Management", {
    focus: "Hauling contracts",
    kinds: [{ kind: "Hauling", unlockRep: 0 }],
  }),
  seed("seed-shubin", "Shubin Interstellar", {
    focus: "Mining support & logistics",
    kinds: [
      { kind: "Delivery", unlockRep: 0 },
      { kind: "Collection", unlockRep: 0 },
    ],
  }),
  seed("seed-rayari", "Rayari Incorporated", {
    focus: "Research collections",
    kinds: [{ kind: "Collection", unlockRep: 0 }],
  }),
  seed("seed-adagio", "Adagio Holdings", {
    focus: "Salvage operations",
    kinds: [{ kind: "Salvage", unlockRep: 0 }],
  }),
  seed("seed-eckhart", "Eckhart Security", {
    focus: "Mercenary contracts",
    kinds: [{ kind: "Mercenary", unlockRep: 0 }],
  }),
  seed("seed-foxwell", "Foxwell Enforcement", {
    focus: "Security & merc work",
    kinds: [{ kind: "Mercenary", unlockRep: 0 }],
  }),
  seed("seed-northrock", "Northrock Service Group", {
    focus: "Security contracts",
    kinds: [{ kind: "Mercenary", unlockRep: 0 }],
  }),
  seed("seed-wikelo", "Wikelo Emporium", {
    focus: "Exotic turn-ins",
    kinds: [
      { kind: "Wikelo", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-ruto", "Ruto", {
    factionType: "Unlawful",
    lawful: false,
    focus: "Criminal contracts",
    kinds: [
      { kind: "Delivery", unlockRep: 0 },
      { kind: "Mercenary", unlockRep: 800 },
    ],
  }),
  seed("seed-vaughn", "Vaughn", {
    factionType: "Unlawful",
    lawful: false,
    focus: "Assassination & criminal ops",
    kinds: [{ kind: "Mercenary", unlockRep: 0 }],
  }),
  seed("seed-klim", "Wallace Klim", {
    factionType: "Unlawful",
    lawful: false,
    focus: "Drug production logistics",
    kinds: [{ kind: "Delivery", unlockRep: 0 }],
  }),
  seed("seed-twitch", 'Tecia "Twitch" Pacheco', {
    factionType: "Unlawful",
    lawful: false,
    focus: "Criminal delivery & data",
    kinds: [{ kind: "Delivery", unlockRep: 0 }],
  }),
  seed("seed-dead-saints", "Dead Saints", {
    factionType: "Unlawful",
    lawful: false,
    area: "Pyro",
    kinds: [
      { kind: "Mercenary", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-xenothreat", "XenoThreat", {
    factionType: "Unlawful",
    lawful: false,
    focus: "Dynamic event opposition",
    kinds: [{ kind: "Mercenary", unlockRep: 0 }],
  }),
  seed("seed-ftl", "FTL Courier", {
    focus: "Courier & delivery",
    kinds: [{ kind: "Delivery", unlockRep: 0 }],
  }),
  seed("seed-ling", "Ling Family Hauling", {
    focus: "Hauling",
    kinds: [{ kind: "Hauling", unlockRep: 0 }],
  }),
  seed("seed-highpoint", "Highpoint Wilderness Specialists", {
    focus: "Exploration support",
    kinds: [
      { kind: "Collection", unlockRep: 0 },
      { kind: "Delivery", unlockRep: 0 },
    ],
  }),
  seed("seed-klescher", "Klescher Rehabilitation Facilities", {
    focus: "Prison labor / maintenance",
    kinds: [{ kind: "Maintenance", unlockRep: 0 }],
  }),
];
