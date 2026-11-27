import { sql } from "./db";

export type InventoryRow = {
  material_name: string;
  mined_quantity: number;
  used_quantity: number;
  available_quantity: number;
};

export async function listInventory(): Promise<InventoryRow[]> {
  return sql<InventoryRow>(
    `with mined as (
       select lower(material_name) as material_key,
              min(material_name) as material_name,
              coalesce(sum(quantity), 0)::float as mined_quantity
       from mining_entries
       group by lower(material_name)
     ),
     used as (
       select lower(material_name) as material_key,
              min(material_name) as material_name,
              coalesce(sum(quantity_used), 0)::float as used_quantity
       from craft_material_usage
       group by lower(material_name)
     )
     select coalesce(m.material_name, u.material_name) as material_name,
            coalesce(m.mined_quantity, 0)::float as mined_quantity,
            coalesce(u.used_quantity, 0)::float as used_quantity,
            (coalesce(m.mined_quantity, 0) - coalesce(u.used_quantity, 0))::float as available_quantity
     from mined m
     full outer join used u on m.material_key = u.material_key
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
