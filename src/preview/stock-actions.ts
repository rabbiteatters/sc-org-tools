import type {
  HoldingKind,
  StockCategory,
  StockItem,
} from "@/lib/stock-types";
import { mutatePreviewState, newId } from "./store";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

const CATEGORIES: StockCategory[] = ["material", "loot", "crafted"];

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

export async function addStockItemAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const itemName = String(formData.get("itemName") ?? "").trim();
    const category = String(formData.get("category") ?? "loot") as StockCategory;
    const quantity = Number(formData.get("quantity"));
    const holderId = String(formData.get("holderId") ?? "") || null;
    if (!itemName) throw new Error("Item name is required.");
    if (!CATEGORIES.includes(category)) {
      throw new Error("Category must be material, loot or crafted.");
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error("Quantity must be greater than zero.");
    }
    const now = new Date().toISOString();
    const line: StockItem = {
      id: newId(),
      item_name: itemName,
      category,
      quantity,
      holder_id: holderId,
      shared: formData.get("shared") === "on" && holderId != null,
      craft_id: null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      created_at: now,
      updated_at: now,
    };
    mutatePreviewState((state) => ({ ...state, stock: [...state.stock, line] }));
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not add stock.");
  }
}

export async function setHoldingAction(
  kind: HoldingKind,
  id: string,
  holderId: string | null,
  shared: boolean,
): Promise<ActionResult> {
  try {
    let found = false;
    const holding = { holder_id: holderId, shared: Boolean(shared && holderId) };
    mutatePreviewState((state) => {
      if (kind === "entry") {
        const mining = state.mining.map((entry) => {
          if (entry.id !== id) return entry;
          found = true;
          return { ...entry, ...holding };
        });
        return { ...state, mining };
      }
      const stock = state.stock.map((line) => {
        if (line.id !== id) return line;
        found = true;
        return { ...line, ...holding, updated_at: new Date().toISOString() };
      });
      return { ...state, stock };
    });
    return found ? { ok: true } : { ok: false, error: "Holding not found." };
  } catch (error) {
    return fail(error, "Could not update holding.");
  }
}

export async function claimHoldingAction(
  kind: HoldingKind,
  id: string,
  claimerId: string,
): Promise<ActionResult> {
  return setHoldingAction(kind, id, claimerId, false);
}

export async function deleteStockItemAction(id: string): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const stock = state.stock.filter((line) => line.id !== id);
      found = stock.length !== state.stock.length;
      return { ...state, stock };
    });
    return found ? { ok: true } : { ok: false, error: "Stock line not found." };
  } catch (error) {
    return fail(error, "Could not delete stock line.");
  }
}
