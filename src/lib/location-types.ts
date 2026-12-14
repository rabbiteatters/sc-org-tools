export type LocationSystem = "stanton" | "pyro" | "nyx" | "other";

export type LocationType =
  | "station"
  | "hub"
  | "mining"
  | "outpost"
  | "gateway"
  | "other";

/** Row shape of the SuperCargo / UEX locations dataset (only the fields we use). */
export type RawLocation = {
  name: string;
  code?: string | null;
  system?: string | null;
  body?: string | null;
};

export type LocationOption = {
  id: string;
  name: string;
  code: string | null;
  system: LocationSystem;
  systemLabel: string;
  /** Kind of place: space station, planet hub, mining site, outpost, jump gateway. */
  type: LocationType;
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
