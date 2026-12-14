import type { InventoryRow } from "@/lib/inventory";
import type { CrewmateReputation, Crewmate } from "@/lib/faction-types";
import type {
  MiningEntry,
} from "@/lib/mining-types";
import type { PreviewState } from "./types";

export function sortedMining(state: PreviewState): MiningEntry[] {
  return [...state.mining].sort(
    (a, b) =>
      b.mined_at.localeCompare(a.mined_at) ||
      b.created_at.localeCompare(a.created_at),
  );
}

export function listInventory(state: PreviewState): InventoryRow[] {
  const rows = new Map<
    string,
    { name: string; mined: number; used: number }
  >();
  for (const line of state.stock) {
    const key = line.item_name.toLowerCase();
    const row = rows.get(key) ?? { name: line.item_name, mined: 0, used: 0 };
    row.mined += line.quantity;
    rows.set(key, row);
  }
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
