"use server";

import { revalidatePath } from "next/cache";
import { requireHoldingAccess } from "@/lib/auth/accounts";
import {
  createStockItem,
  deleteStockItem,
  setHolding,
} from "@/lib/stock";
import type { HoldingKind, StockCategory } from "@/lib/stock-types";
import { paths } from "@/lib/app-paths";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function refresh() {
  revalidatePath(paths.mining);
  revalidatePath(paths.storage);
  revalidatePath(paths.craft);
}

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
    await requireHoldingAccess();
    const { visibilityFromForm } = await import("@/lib/auth/visibility");
    const visibility = visibilityFromForm(formData);
    await createStockItem({
      itemName: String(formData.get("itemName") ?? ""),
      category: String(formData.get("category") ?? "loot") as StockCategory,
      quantity: Number(formData.get("quantity")),
      holderId: String(formData.get("holderId") ?? "") || null,
      shared: formData.get("shared") === "on",
      notes: String(formData.get("notes") ?? ""),
      visibility: visibility.visibility,
      sharedOrgSids: visibility.sharedOrgSids,
    });
    refresh();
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
    await requireHoldingAccess();
    if (!(await setHolding(kind, id, holderId, shared))) {
      return { ok: false, error: "Holding not found." };
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not update holding.");
  }
}

/** A guild member takes a shared line: they hold it and it is no longer offered. */
export async function claimHoldingAction(
  kind: HoldingKind,
  id: string,
  claimerId: string,
): Promise<ActionResult> {
  return setHoldingAction(kind, id, claimerId, false);
}

export async function deleteStockItemAction(id: string): Promise<ActionResult> {
  try {
    await requireHoldingAccess();
    if (!(await deleteStockItem(id))) {
      return { ok: false, error: "Stock line not found." };
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not delete stock line.");
  }
}
