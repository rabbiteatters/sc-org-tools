import type { InventoryRow } from "@/lib/inventory";
import type { CrewmateReputation, Crewmate } from "@/lib/faction-types";
import type {
  MaterialSummary,
  MiningEntry,
  QualitySummary,
} from "@/lib/mining-types";
import type { PreviewState } from "./types";

export function sortedMining(state: PreviewState): MiningEntry[] {
  return [...state.mining].sort(
    (a, b) =>
      b.mined_at.localeCompare(a.mined_at) ||
      b.created_at.localeCompare(a.created_at),
  );
}

export function summarizeByMaterial(state: PreviewState): MaterialSummary[] {
  const groups = new Map<string, MiningEntry[]>();
  for (const entry of state.mining) {
    const list = groups.get(entry.material_name) ?? [];
    list.push(entry);
    groups.set(entry.material_name, list);
  }
  return [...groups.entries()]
    .map(([material_name, entries]) => {
      const qualities = entries.map((e) => e.quality);
      return {
        material_name,
        entry_count: entries.length,
        total_quantity: entries.reduce((sum, e) => sum + e.quantity, 0),
        avg_quality: qualities.reduce((sum, q) => sum + q, 0) / qualities.length,
        min_quality: Math.min(...qualities),
        max_quality: Math.max(...qualities),
      };
    })
    .sort(
      (a, b) =>
        b.total_quantity - a.total_quantity ||
        a.material_name.localeCompare(b.material_name),
    );
}

const BANDS: { label: string; min: number }[] = [
  { label: "90–100%", min: 90 },
  { label: "75–89%", min: 75 },
  { label: "50–74%", min: 50 },
  { label: "25–49%", min: 25 },
  { label: "0–24%", min: 0 },
];

export function summarizeByQuality(state: PreviewState): QualitySummary[] {
  return BANDS.map((band, index) => {
    const upper = index === 0 ? Infinity : BANDS[index - 1].min;
    const entries = state.mining.filter(
      (e) => e.quality >= band.min && e.quality < upper,
    );
    return {
      quality_band: band.label,
      entry_count: entries.length,
      total_quantity: entries.reduce((sum, e) => sum + e.quantity, 0),
    };
  }).filter((row) => row.entry_count > 0);
}

export function listInventory(state: PreviewState): InventoryRow[] {
  const rows = new Map<
    string,
    { name: string; mined: number; used: number }
  >();
  for (const entry of state.mining) {
    const key = entry.material_name.toLowerCase();
    const row = rows.get(key) ?? { name: entry.material_name, mined: 0, used: 0 };
    if (entry.material_name < row.name) row.name = entry.material_name;
    row.mined += entry.quantity;
    rows.set(key, row);
  }
  for (const use of state.usage) {
    const key = use.material_name.toLowerCase();
    const row = rows.get(key) ?? { name: use.material_name, mined: 0, used: 0 };
    row.used += use.quantity_used;
    rows.set(key, row);
  }
  return [...rows.values()]
    .map((row) => ({
      material_name: row.name,
      mined_quantity: row.mined,
      used_quantity: row.used,
      available_quantity: row.mined - row.used,
    }))
    .sort(
      (a, b) =>
        b.available_quantity - a.available_quantity ||
        a.material_name.localeCompare(b.material_name),
    );
}

export function availableByMaterial(
  inventory: InventoryRow[],
): Record<string, number> {
  return Object.fromEntries(
    inventory.map((row) => [
      row.material_name.toLowerCase(),
      row.available_quantity,
    ]),
  );
}

export function sortedCrewmates(state: PreviewState): Crewmate[] {
  return [...state.crewmates].sort((a, b) =>
    a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
  );
}

export function joinedReputations(state: PreviewState): CrewmateReputation[] {
  const byId = new Map(state.crewmates.map((c) => [c.id, c]));
  return state.reputations
    .flatMap((rep) => {
      const crew = byId.get(rep.crewmate_id);
      if (!crew) return [];
      return [
        {
          ...rep,
          crewmate_name: crew.name,
          crewmate_callsign: crew.callsign,
        },
      ];
    })
    .sort(
      (a, b) =>
        (a.crewmate_name ?? "")
          .toLowerCase()
          .localeCompare((b.crewmate_name ?? "").toLowerCase()) ||
        a.faction_name.toLowerCase().localeCompare(b.faction_name.toLowerCase()),
    );
}
