import { sql } from "./db";

export type InventoryRow = {
  material_name: string;
  mined_quantity: number;
  used_quantity: number;
  available_quantity: number;
};

export async function listInventory(): Promise<InventoryRow[]> {
  return sql<InventoryRow>(
    `with moves as (
       select lower(material_name) as material_key, material_name,
              quantity::float as logged, 0::float as used
       from mining_entries
       union all
       select lower(item_name), item_name, quantity::float, 0::float
       from stock_items
       union all
       select lower(material_name), material_name, 0::float, quantity_used::float
       from craft_material_usage
     )
     select min(material_name) as material_name,
            coalesce(sum(logged), 0)::float as mined_quantity,
            coalesce(sum(used), 0)::float as used_quantity,
            (coalesce(sum(logged), 0) - coalesce(sum(used), 0))::float as available_quantity
     from moves
     group by material_key
     order by available_quantity desc, material_name asc`,
  );
}

export async function getAvailableMap(): Promise<Map<string, number>> {
  const rows = await listInventory();
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(row.material_name.toLowerCase(), row.available_quantity);
  }
  return map;
}
