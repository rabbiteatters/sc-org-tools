"use server";

import { revalidatePath } from "next/cache";
import {
  completeCraft,
  createBlueprint,
  deleteBlueprint,
  deleteCraftCompletion,
} from "@/lib/blueprints";
import type { BlueprintKind } from "@/lib/blueprint-types";
import { paths } from "@/lib/app-paths";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

export async function completeCraftAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const blueprintId = String(formData.get("blueprintId") ?? "");
    const quantity = Number(formData.get("quantity"));
    const notes = String(formData.get("notes") ?? "");
    const { visibilityFromForm } = await import("@/lib/auth/visibility");
    const visibility = visibilityFromForm(formData);
    await completeCraft({
      blueprintId,
      quantity,
      notes,
      visibility: visibility.visibility,
      sharedOrgSids: visibility.sharedOrgSids,
    });
    revalidatePath(paths.mining);
    revalidatePath(paths.craft);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not complete craft.",
    };
  }
}

export async function createBlueprintAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const name = String(formData.get("name") ?? "");
    const kind = String(formData.get("kind") ?? "blueprint") as BlueprintKind;
    const description = String(formData.get("description") ?? "");
    const materialNames = formData.getAll("materialName").map(String);
    const materialQtys = formData.getAll("materialQty").map(Number);
    const materials = materialNames.map((materialName, index) => ({
      materialName,
      quantityPerCraft: materialQtys[index],
    }));
    await createBlueprint({ name, kind, description, materials });
    revalidatePath(paths.craft);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not create blueprint.",
    };
  }
}

export async function deleteBlueprintAction(
  id: string,
): Promise<ActionResult> {
  try {
    const deleted = await deleteBlueprint(id);
    if (!deleted) return { ok: false, error: "Blueprint not found." };
    revalidatePath(paths.craft);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not delete blueprint.",
    };
  }
}

export async function deleteCraftAction(id: string): Promise<ActionResult> {
  try {
    const deleted = await deleteCraftCompletion(id);
    if (!deleted) return { ok: false, error: "Craft record not found." };
    revalidatePath(paths.mining);
    revalidatePath(paths.craft);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not delete craft.",
    };
  }
}
