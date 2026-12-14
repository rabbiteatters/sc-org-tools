import snapshot from "./refinery-bonuses-snapshot.json";

/** Yield bonus in percent, by refinery name and then lowercase material base name. */
export type RefineryBonuses = Record<string, Record<string, number>>;

export type UexYieldRow = {
  commodity_name?: string | null;
  space_station_name?: string | null;
  terminal_name?: string | null;
  value?: number | null;
};

/** UEX refineries_yields rows to a bonus table keyed by station name. */
export function bonusesFromUex(rows: UexYieldRow[]): RefineryBonuses {
  const table: RefineryBonuses = {};
  for (const row of rows) {
    const station =
      row.space_station_name || String(row.terminal_name ?? "").split(" - ").pop() || "";
    const material = String(row.commodity_name ?? "")
      .replace(/\s*\((ore|raw)\)\s*$/i, "")
      .trim()
      .toLowerCase();
    if (!station || !material || typeof row.value !== "number") continue;
    (table[station] ??= {})[material] = row.value;
  }
  return table;
}

/** Bundled UEX snapshot, used offline and in Preview Mode. */
export const SNAPSHOT_BONUSES: RefineryBonuses = snapshot.stations;
export const SNAPSHOT_FETCHED_AT: string = snapshot.fetchedAt;
