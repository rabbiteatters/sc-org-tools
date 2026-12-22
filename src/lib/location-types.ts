export type LocationSystem = "stanton" | "pyro" | "nyx" | "other";

export type LocationType =
  | "station"
  | "hub"
  | "mining"
  | "outpost"
  | "gateway"
  | "other";

/**
 * Usage contexts for terminal / tool UIs.
 * A location can appear in several contexts (e.g. ASOP + cargo elevator).
 * Heuristic tags until a real API provides them — easy to replace.
 */
export type LocationContext =
  | "asop"
  | "admin"
  | "cargo_elevator"
  | "poi";

export type LocationSortKey =
  | "default"
  | "name-asc"
  | "name-desc"
  | "system"
  | "type"
  | "planet";

/** Row shape of the SuperCargo / UEX locations dataset (only the fields we use). */
export type RawLocation = {
  name: string;
  code?: string | null;
  system?: string | null;
  body?: string | null;
  /** Optional explicit contexts from a future API; otherwise inferred. */
  contexts?: LocationContext[] | null;
};

export type LocationOption = {
  id: string;
  name: string;
  code: string | null;
  system: LocationSystem;
  systemLabel: string;
  /** Kind of place: space station, planet hub, mining site, outpost, jump gateway. */
  type: LocationType;
  /** Terminal / tool contexts this location is valid for. */
  contexts: LocationContext[];
  /** Planet (or system-level bucket) used for the group heading. */
  planet: string;
  /** Moon name when the location sits on a moon of `planet`. */
  moon: string | null;
  /** "Stanton · Crusader" style heading. */
  group: string;
};

export type LocationsSource = "live" | "cached" | "fallback";

export type LocationsPayload = {
  locations: LocationOption[];
  source: LocationsSource;
  provider: "uex";
  fetchedAt: string | null;
  statusMessage: string;
  count: number;
};
