import { randomUUID } from "node:crypto";
import { sql } from "./db";
import type {
  HoldingKind,
  StockCategory,
  StockItem,
  StockItemInput,
} from "./stock-types";
import { currentVisibilityContext, visibilityWhere } from "./auth/visibility";

const STOCK_COLUMNS = `id, item_name, category, quantity, holder_id, shared, craft_id,
            notes, owner_discord_id, visibility, shared_org_sids, created_at, updated_at`;

const CATEGORIES: StockCategory[] = ["material", "loot", "crafted"];

export async function listStockItems(): Promise<StockItem[]> {
  const ctx = await currentVisibilityContext();
  const filter = visibilityWhere("stock_items", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
  });
  return sql<StockItem>(
    `select ${STOCK_COLUMNS}
     from stock_items
     where ${filter.clause}
     order by lower(item_name) asc, created_at desc`,
    filter.params,
  );
}

export async function createStockItem(
  input: StockItemInput,
  craftId?: string,
): Promise<StockItem> {
  const itemName = input.itemName.trim();
  if (!itemName) throw new Error("Item name is required.");
  if (!CATEGORIES.includes(input.category)) {
    throw new Error("Category must be material, loot or crafted.");
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error("Quantity must be greater than zero.");
  }
  const holderId = input.holderId?.trim() || null;
  const ctx = await currentVisibilityContext();
  const visibility = input.visibility === "shared" ? "shared" : "private";
  const sharedOrgSids =
    visibility === "shared"
      ? (input.sharedOrgSids ?? ctx.defaultShare.sharedOrgSids)
      : [];
  const rows = await sql<StockItem>(
    `insert into stock_items (
       id, item_name, category, quantity, holder_id, shared, craft_id, notes,
       owner_discord_id, visibility, shared_org_sids
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     returning ${STOCK_COLUMNS}`,
    [
      randomUUID(),
      itemName,
      input.category,
      input.quantity,
      holderId,
      Boolean(input.shared && holderId),
      craftId ?? null,
      input.notes?.trim() || null,
      input.ownerDiscordId ?? ctx.discordId,
      visibility,
      sharedOrgSids,
    ],
  );
  return rows[0];
}

export async function deleteStockItem(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from stock_items where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}

/** Sets who holds a line and whether it is shared. Unheld lines cannot be shared. */
export async function setHolding(
  kind: HoldingKind,
  id: string,
  holderId: string | null,
  shared: boolean,
): Promise<boolean> {
  const table = kind === "entry" ? "mining_entries" : "stock_items";
  const rows = await sql<{ id: string }>(
    `update ${table} set holder_id = $2, shared = $3, updated_at = now()
     where id = $1 returning id`,
    [id, holderId, Boolean(shared && holderId)],
  );
  return rows.length > 0;
}
