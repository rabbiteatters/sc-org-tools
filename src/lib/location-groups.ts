import type {
  LocationContext,
  LocationOption,
  LocationSortKey,
  LocationSystem,
  LocationType,
  RawLocation,
} from "./location-types";

export const SYSTEM_ORDER: LocationSystem[] = [
  "stanton",
  "pyro",
  "nyx",
  "other",
];

export const SYSTEM_LABELS: Record<LocationSystem, string> = {
  stanton: "Stanton",
  pyro: "Pyro",
  nyx: "Nyx",
  other: "Other",
};

export const TYPE_ORDER: LocationType[] = [
  "station",
  "hub",
  "mining",
  "outpost",
  "gateway",
  "other",
];

export const TYPE_LABELS: Record<LocationType, string> = {
  station: "Space station",
  hub: "Planet hub",
  mining: "Mining site",
  outpost: "Outpost",
  gateway: "Jump gateway",
  other: "Other",
};

export const CONTEXT_ORDER: LocationContext[] = [
  "asop",
  "admin",
  "cargo_elevator",
  "poi",
];

export const CONTEXT_LABELS: Record<LocationContext, string> = {
  asop: "ASOP",
  admin: "Admin",
  cargo_elevator: "Cargo elevator",
  poi: "POI",
};

export const SORT_ORDER: LocationSortKey[] = [
  "default",
  "name-asc",
  "name-desc",
  "system",
  "type",
  "planet",
];

export const SORT_LABELS: Record<LocationSortKey, string> = {
  default: "Grouped (default)",
  "name-asc": "Name A–Z",
  "name-desc": "Name Z–A",
  system: "System",
  type: "Location type",
  planet: "Planet / body",
};

const STATION_RULES =
  /^[a-z]{3}-l\d\b|port tressler|everus harbor|baijini point|seraphim station|checkmate|ruin station|orbituary|patch city|endgame|rat's nest|gaslight|stag's rut|starlight service station|grimhex|pyro .*station/i;
const HUB_RULES = /^(lorville|area18|orison|new babbage|levski)$|spaceport/i;
const OUTPOST_RULES =
  /depot|service station|refuel|fuel 'n|distribution cent|windfall|dudley/i;
const MINING_RULES = /mining|\bmines?\b|mineral reserve|kudre ore|shubin|tram & myers/i;

/** Heuristic: the locations feed has no type field, so classify from the name. */
export function classifyLocationType(
  name: string,
  planet: string,
): LocationType {
  if (/gateway/i.test(name)) return "gateway";
  if (STATION_RULES.test(name)) return "station";
  if (HUB_RULES.test(name)) return "hub";
  if (MINING_RULES.test(name)) return "mining";
  if (OUTPOST_RULES.test(name)) return "outpost";
  if (planet === "Open space / stations") return "other";
  return "outpost";
}

const ASOP_NAME_RULES =
  /^[a-z]{3}-l\d\b|port tressler|everus harbor|baijini point|seraphim|grimhex|area\s*18|lorville|orison|new babbage|levski|checkmate|ruin station|orbituary|patch city|endgame|rat's nest|gaslight|august dunlow/i;
const ADMIN_NAME_RULES =
  /area\s*18|lorville|orison|new babbage|levski|port tressler|everus harbor|baijini point|seraphim|grimhex|checkmate|orbituary/i;
const CARGO_ELEVATOR_RULES =
  /port tressler|everus harbor|baijini point|seraphim|area\s*18|lorville|orison|new babbage|levski|distribution cent|depot|covalex|refuel|fuel 'n|service station|^[a-z]{3}-l\d\b|grimhex|checkmate|orbituary|patch city|endgame/i;

/**
 * Heuristic context tags for ASOP / admin / cargo elevator / POI UIs.
 * Prefer explicit `raw.contexts` from an API when present.
 */
export function classifyLocationContexts(
  name: string,
  type: LocationType,
  explicit?: LocationContext[] | null,
): LocationContext[] {
  if (explicit && explicit.length > 0) {
    const seen = new Set<LocationContext>();
    const out: LocationContext[] = [];
    for (const ctx of explicit) {
      if (!CONTEXT_ORDER.includes(ctx) || seen.has(ctx)) continue;
      seen.add(ctx);
      out.push(ctx);
    }
    if (out.length > 0) return out;
  }

  const tags = new Set<LocationContext>();
  if (type === "station" || type === "hub" || ASOP_NAME_RULES.test(name)) {
    tags.add("asop");
  }
  if (type === "hub" || ADMIN_NAME_RULES.test(name)) {
    tags.add("admin");
  }
  if (
    type === "station" ||
    type === "hub" ||
    CARGO_ELEVATOR_RULES.test(name) ||
    /depot|distribution/i.test(name)
  ) {
    tags.add("cargo_elevator");
  }
  if (
    type === "mining" ||
    type === "outpost" ||
    type === "gateway" ||
    type === "other" ||
    tags.size === 0
  ) {
    tags.add("poi");
  }
  return CONTEXT_ORDER.filter((ctx) => tags.has(ctx));
}

const MOON_TO_PLANET: Record<string, string> = {
  arial: "Hurston",
  aberdeen: "Hurston",
  magda: "Hurston",
  ita: "Hurston",
  cellin: "Crusader",
  daymar: "Crusader",
  yela: "Crusader",
  lyria: "ArcCorp",
  wala: "ArcCorp",
  calliope: "microTech",
  clio: "microTech",
  euterpe: "microTech",
};

const CANONICAL_BODY: Record<string, string> = {
  hurston: "Hurston",
  crusader: "Crusader",
  arccorp: "ArcCorp",
  "arc corp": "ArcCorp",
  microtech: "microTech",
  "micro tech": "microTech",
};

const NAME_PLANET_RULES: { re: RegExp; planet: string }[] = [
  { re: /\bARC-L\d/i, planet: "ArcCorp" },
  { re: /\bCRU-L\d/i, planet: "Crusader" },
  { re: /\bHUR-L\d/i, planet: "Hurston" },
  { re: /\bMIC-L\d/i, planet: "microTech" },
  { re: /everus|lorville|teasa|hdms|hdpc|dunboro|samson/i, planet: "Hurston" },
  { re: /baijini|area\s*18|arccorp/i, planet: "ArcCorp" },
  { re: /seraphim|olisar|grim\s*hex|orison|august dunlow|astor/i, planet: "Crusader" },
  { re: /tressler|new\s*babbage|nb int|riker|microtech/i, planet: "microTech" },
];

function titleCaseWord(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeSystem(
  system: string | null | undefined,
  body: string,
  name: string,
): LocationSystem {
  const s = (system ?? "").trim().toLowerCase();
  if (s === "stanton" || s === "pyro" || s === "nyx") return s;
  if (/^pyro\b/i.test(body)) return "pyro";
  const key = body.toLowerCase();
  if (CANONICAL_BODY[key] || MOON_TO_PLANET[key]) return "stanton";
  if (NAME_PLANET_RULES.some((rule) => rule.re.test(name))) return "stanton";
  return "other";
}

function resolvePlanet(
  system: LocationSystem,
  rawBody: string,
  name: string,
): { planet: string; moon: string | null } {
  const bodyKey = rawBody.toLowerCase();
  if (/gateway/i.test(name)) return { planet: "Jump gateways", moon: null };

  if (system === "pyro" || system === "nyx") {
    if (rawBody) return { planet: rawBody, moon: null };
    return { planet: "Open space / stations", moon: null };
  }

  const parent = MOON_TO_PLANET[bodyKey];
  if (parent) {
    return { planet: parent, moon: titleCaseWord(bodyKey) };
  }
  if (CANONICAL_BODY[bodyKey]) {
    return { planet: CANONICAL_BODY[bodyKey], moon: null };
  }
  if (rawBody) return { planet: rawBody, moon: null };

  for (const rule of NAME_PLANET_RULES) {
    if (rule.re.test(name)) return { planet: rule.planet, moon: null };
  }
  return { planet: "Open space / stations", moon: null };
}

export function buildLocationOption(raw: RawLocation): LocationOption | null {
  const name = String(raw.name ?? "").trim();
  if (!name) return null;
  const rawBody = String(raw.body ?? "").trim();
  const system = normalizeSystem(raw.system, rawBody, name);
  const { planet, moon } = resolvePlanet(system, rawBody, name);
  const systemLabel = SYSTEM_LABELS[system];
  const code = raw.code ? String(raw.code).trim() : "";
  const type = classifyLocationType(name, planet);
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    name,
    code: code && code !== name ? code : null,
    system,
    systemLabel,
    type,
    contexts: classifyLocationContexts(name, type, raw.contexts),
    planet,
    moon,
    group: `${systemLabel} · ${planet}`,
  };
}

export function buildLocationOptions(rows: RawLocation[]): LocationOption[] {
  const seen = new Set<string>();
  const out: LocationOption[] = [];
  for (const row of rows) {
    const option = buildLocationOption(row);
    if (!option || seen.has(option.id)) continue;
    seen.add(option.id);
    out.push(option);
  }
  return sortLocationOptions(out);
}

function planetRank(planet: string): number {
  if (planet === "Jump gateways") return 2;
  if (planet === "Open space / stations") return 1;
  return 0;
}

export function sortLocationOptions(
  list: LocationOption[],
  sortKey: LocationSortKey = "default",
): LocationOption[] {
  const byName = (a: LocationOption, b: LocationOption) =>
    a.name.localeCompare(b.name, "en", { numeric: true });

  if (sortKey === "name-asc") return [...list].sort(byName);
  if (sortKey === "name-desc") return [...list].sort((a, b) => byName(b, a));
  if (sortKey === "system") {
    return [...list].sort((a, b) => {
      const sys =
        SYSTEM_ORDER.indexOf(a.system) - SYSTEM_ORDER.indexOf(b.system);
      if (sys !== 0) return sys;
      return byName(a, b);
    });
  }
  if (sortKey === "type") {
    return [...list].sort((a, b) => {
      const type = TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
      if (type !== 0) return type;
      return byName(a, b);
    });
  }
  if (sortKey === "planet") {
    return [...list].sort((a, b) => {
      const planet = a.planet.localeCompare(b.planet, "en", { numeric: true });
      if (planet !== 0) return planet;
      return byName(a, b);
    });
  }

  return [...list].sort((a, b) => {
    const sys = SYSTEM_ORDER.indexOf(a.system) - SYSTEM_ORDER.indexOf(b.system);
    if (sys !== 0) return sys;
    const rank = planetRank(a.planet) - planetRank(b.planet);
    if (rank !== 0) return rank;
    const planet = a.planet.localeCompare(b.planet, "en", { numeric: true });
    if (planet !== 0) return planet;
    return byName(a, b);
  });
}

export function locationHasContext(
  location: LocationOption,
  contexts: LocationContext[],
): boolean {
  if (contexts.length === 0) return true;
  return contexts.some((ctx) => location.contexts.includes(ctx));
}
