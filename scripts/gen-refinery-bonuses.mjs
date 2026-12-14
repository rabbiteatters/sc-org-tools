/*
 * Regenerates src/lib/refinery-bonuses-snapshot.json from the UEX
 * refineries_yields feed: the per-station, per-material yield bonus (percent).
 * The app fetches the same feed live; the snapshot is the offline and Preview
 * Mode fallback. Run: node scripts/gen-refinery-bonuses.mjs
 */
import fs from "node:fs";

const SOURCE = "https://api.uexcorp.uk/2.0/refineries_yields";
const out = new URL("../src/lib/refinery-bonuses-snapshot.json", import.meta.url);

const response = await fetch(SOURCE, { headers: { Accept: "application/json" } });
if (!response.ok) throw new Error(`UEX HTTP ${response.status}`);
const body = await response.json();
if (body.status !== "ok" || !Array.isArray(body.data)) throw new Error("Unexpected UEX response");

const stations = {};
for (const row of body.data) {
  const station = row.space_station_name || String(row.terminal_name ?? "").split(" - ").pop();
  const material = String(row.commodity_name ?? "")
    .replace(/\s*\((ore|raw)\)\s*$/i, "")
    .trim()
    .toLowerCase();
  if (!station || !material || typeof row.value !== "number") continue;
  (stations[station] ??= {})[material] = row.value;
}

const sorted = Object.fromEntries(
  Object.keys(stations)
    .sort()
    .map((station) => [
      station,
      Object.fromEntries(Object.entries(stations[station]).sort(([a], [b]) => a.localeCompare(b))),
    ]),
);
fs.writeFileSync(
  out,
  `${JSON.stringify({ source: SOURCE, fetchedAt: new Date().toISOString(), stations: sorted }, null, 2)}\n`,
);
console.log(`${Object.keys(sorted).length} stations, ${body.data.length} rows`);
