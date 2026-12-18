import { sql } from "./db";
import { currentVisibilityContext, visibilityWhere } from "./auth/visibility";

export type InventoryRow = {
  material_name: string;
  mined_quantity: number;
  used_quantity: number;
  available_quantity: number;
};

export async function listInventory(): Promise<InventoryRow[]> {
  const ctx = await currentVisibilityContext();
  const mining = visibilityWhere("m", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
    }, 1);
  const stock = visibilityWhere("s", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
  }, mining.next);
  const craftStart = stock.next;
  // Craft usage is visible when the parent craft_completions row is.
  const craftVis = visibilityWhere("c", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
  }, craftStart);

  return sql<InventoryRow>(
    `with moves as (
       select lower(m.material_name) as material_key, m.material_name,
              m.quantity::float as logged, 0::float as used
       from mining_entries m
       where ${mining.clause}
       union all
       select lower(s.item_name), s.item_name, s.quantity::float, 0::float
       from stock_items s
       where ${stock.clause}
       union all
       select lower(u.material_name), u.material_name, 0::float, u.quantity_used::float
       from craft_material_usage u
       join craft_completions c on c.id = u.craft_id
       where ${craftVis.clause}
     )
     select min(material_name) as material_name,
            coalesce(sum(logged), 0)::float as mined_quantity,
            coalesce(sum(used), 0)::float as used_quantity,
            (coalesce(sum(logged), 0) - coalesce(sum(used), 0))::float as available_quantity
     from moves
     group by material_key
     order by available_quantity desc, material_name asc`,
    [...mining.params, ...stock.params, ...craftVis.params],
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
