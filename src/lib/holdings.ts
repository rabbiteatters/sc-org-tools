import type { InventoryRow } from "./inventory";
import { baseMaterialName } from "./material-form";
import type { MinablesPayload } from "./minable-types";
import type { MiningEntry } from "./mining-types";
import type { Holding, StockItem } from "./stock-types";

/** Every held line of storage: mining entries plus hand-counted stock. */
export function buildHoldings(
  entries: MiningEntry[],
  stock: StockItem[],
): Holding[] {
  const holdings: Holding[] = [];
  for (const entry of entries) {
    holdings.push({
      kind: "entry",
      id: entry.id,
      itemName: entry.material_name,
      category: "material",
      quantity: entry.quantity,
      holderId: entry.holder_id ?? null,
      shared: entry.shared ?? false,
      origin: entry.source === "picked_up" ? "Picked up" : "Mined",
      notes: entry.notes,
    });
  }
  for (const item of stock) {
    holdings.push({
      kind: "stock",
      id: item.id,
      itemName: item.item_name,
      category: item.category,
      quantity: item.quantity,
      holderId: item.holder_id,
      shared: item.shared,
      origin:
        item.craft_id != null
          ? "Crafted"
          : item.category === "loot"
            ? "Loot"
            : "Counted",
      notes: item.notes,
    });
  }
  return holdings;
}

/**
 * Inventory limited to materials. Loot and crafted items share the inventory
 * (so crafts can spend them) but do not belong in the material lists.
 */
export function materialInventory(
  inventory: InventoryRow[],
  stock: StockItem[],
  entries: MiningEntry[],
): InventoryRow[] {
  const items = new Set(
    stock
      .filter((line) => line.category !== "material")
      .map((line) => line.item_name.toLowerCase()),
  );
  const mined = new Set(entries.map((entry) => entry.material_name.toLowerCase()));
  return inventory.filter((row) => {
    const key = row.material_name.toLowerCase();
    return !items.has(key) || mined.has(key);
  });
}

/**
 * Mining only deals in minable materials: drops stocked rows for anything the
 * minables list does not know (blueprint ingredients, items counted by hand).
 */
export function minableInventory(
  inventory: InventoryRow[],
  minables: MinablesPayload,
): InventoryRow[] {
  const known = new Set(
    minables.materials.map((material) => baseMaterialName(material.name).toLowerCase()),
  );
  return inventory.filter((row) =>
    known.has(baseMaterialName(row.material_name).toLowerCase()),
  );
}