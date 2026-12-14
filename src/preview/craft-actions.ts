import type {
  Blueprint,
  BlueprintKind,
  CraftCompletion,
} from "@/lib/blueprint-types";
import { loadSnapshot } from "./data";
import { listInventory } from "./queries";
import { getPreviewState, mutatePreviewState, newId } from "./store";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

async function findRecipe(id: string): Promise<Blueprint | null> {
  const local = getPreviewState().blueprints.find((bp) => bp.id === id);
  if (local) return local;
  const catalog = await loadSnapshot("craft-catalog");
  return catalog.recipes.find((recipe) => recipe.id === id) ?? null;
}

export async function completeCraftAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const blueprintId = String(formData.get("blueprintId") ?? "");
    const quantity = Number(formData.get("quantity"));
    const notes = String(formData.get("notes") ?? "");
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Quantity must be a positive whole number.");
    }
    const blueprint = await findRecipe(blueprintId);
    if (!blueprint) throw new Error("Blueprint not found.");
    if (blueprint.materials.length === 0) {
      throw new Error("Blueprint has no materials configured.");
    }

    const available = new Map(
      listInventory(getPreviewState()).map((row) => [
        row.material_name.toLowerCase(),
        row.available_quantity,
      ]),
    );
    const needs = blueprint.materials.map((mat) => {
      const needed = mat.quantity_per_craft * quantity;
      const have = available.get(mat.material_name.toLowerCase()) ?? 0;
      return {
        name: mat.material_name,
        needed,
        missing: Math.max(0, needed - have),
      };
    });
    const short = needs.filter((need) => need.missing > 0);
    if (short.length > 0) {
      throw new Error(
        `Not enough inventory: ${short
          .map((need) => `${need.name} (need ${need.missing} more)`)
          .join(", ")}`,
      );
    }

    const craftId = newId();
    const craft: CraftCompletion = {
      id: craftId,
      blueprint_id: blueprint.id,
      blueprint_name: blueprint.name,
      quantity,
      notes: notes.trim() || null,
      completed_at: new Date().toISOString(),
    };
    const now = craft.completed_at;
    mutatePreviewState((state) => ({
      ...state,
      crafts: [craft, ...state.crafts],
      stock:
        blueprint.kind === "blueprint"
          ? [
              ...state.stock,
              {
                id: newId(),
                item_name: blueprint.name,
                category: "crafted" as const,
                quantity,
                holder_id: null,
                shared: false,
                craft_id: craftId,
                notes: null,
                created_at: now,
                updated_at: now,
              },
            ]
          : state.stock,
      usage: [
        ...state.usage,
        ...needs.map((need) => ({
          id: newId(),
          craft_id: craftId,
          material_name: need.name,
          quantity_used: need.needed,
        })),
      ],
    }));
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not complete craft.");
  }
}

export async function createBlueprintAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const name = String(formData.get("name") ?? "").trim();
    const kind = String(formData.get("kind") ?? "blueprint") as BlueprintKind;
    const description = String(formData.get("description") ?? "").trim();
    if (!name) throw new Error("Blueprint name is required.");
    if (kind !== "blueprint" && kind !== "wikelo") {
      throw new Error("Kind must be blueprint or wikelo.");
    }
    const names = formData.getAll("materialName").map(String);
    const qtys = formData.getAll("materialQty").map(Number);
    const materials = names
      .map((materialName, index) => ({
        materialName: materialName.trim(),
        quantityPerCraft: qtys[index],
      }))
      .filter((m) => m.materialName.length > 0);
    if (materials.length === 0) {
      throw new Error("Add at least one material requirement.");
    }
    for (const material of materials) {
      if (
        !Number.isFinite(material.quantityPerCraft) ||
        material.quantityPerCraft <= 0
      ) {
        throw new Error("Material quantities must be greater than zero.");
      }
    }
    const id = newId();
    const now = new Date().toISOString();
    const blueprint: Blueprint = {
      id,
      name,
      kind,
      description: description || null,
      is_seed: false,
      created_at: now,
      updated_at: now,
      materials: materials.map((m) => ({
        id: newId(),
        blueprint_id: id,
        material_name: m.materialName,
        quantity_per_craft: m.quantityPerCraft,
      })),
    };
    mutatePreviewState((state) => ({
      ...state,
      blueprints: [...state.blueprints, blueprint],
    }));
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not create blueprint.");
  }
}

export async function deleteBlueprintAction(
  id: string,
): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const blueprints = state.blueprints.filter((bp) => bp.id !== id);
      found = blueprints.length !== state.blueprints.length;
      return { ...state, blueprints };
    });
    return found ? { ok: true } : { ok: false, error: "Blueprint not found." };
  } catch (error) {
    return fail(error, "Could not delete blueprint.");
  }
}

export async function deleteCraftAction(id: string): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const crafts = state.crafts.filter((craft) => craft.id !== id);
      found = crafts.length !== state.crafts.length;
      return {
        ...state,
        crafts,
        usage: state.usage.filter((use) => use.craft_id !== id),
        stock: state.stock.filter((line) => line.craft_id !== id),
      };
    });
    return found ? { ok: true } : { ok: false, error: "Craft record not found." };
  } catch (error) {
    return fail(error, "Could not delete craft.");
  }
}
