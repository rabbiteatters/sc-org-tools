import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { createStockItem } from "./stock";
import { getAvailableMap } from "./inventory";
import type {
  Blueprint,
  BlueprintInput,
  BlueprintKind,
  BlueprintMaterial,
  CraftCompletion,
  CraftPlan,
  MaterialNeed,
} from "./blueprint-types";

export type {
  Blueprint,
  BlueprintInput,
  BlueprintKind,
  BlueprintMaterial,
  CraftCompletion,
  CraftPlan,
  MaterialNeed,
} from "./blueprint-types";

async function loadMaterials(
  blueprintIds: string[],
): Promise<Map<string, BlueprintMaterial[]>> {
  const map = new Map<string, BlueprintMaterial[]>();
  if (blueprintIds.length === 0) return map;
  const placeholders = blueprintIds.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await sql<BlueprintMaterial>(
    `select id, blueprint_id, material_name, quantity_per_craft
     from blueprint_materials
     where blueprint_id in (${placeholders})
     order by material_name asc`,
    blueprintIds,
  );
  for (const row of rows) {
    const list = map.get(row.blueprint_id) ?? [];
    list.push(row);
    map.set(row.blueprint_id, list);
  }
  return map;
}

/** Local DB recipes only (customs + legacy seeds). */
export async function listLocalBlueprints(): Promise<Blueprint[]> {
  const rows = await sql<Omit<Blueprint, "materials">>(
    `select id, name, kind, description, is_seed, created_at, updated_at
     from blueprints
     order by kind asc, name asc`,
  );
  const materials = await loadMaterials(rows.map((r) => r.id));
  return rows.map((row) => ({
    ...row,
    materials: materials.get(row.id) ?? [],
  }));
}

/** @deprecated Prefer getCraftCatalog(); kept for local-editor listings. */
export async function listBlueprints(): Promise<Blueprint[]> {
  return listLocalBlueprints();
}

export async function getBlueprint(id: string): Promise<Blueprint | null> {
  const { findCatalogRecipe } = await import("./craft-catalog");
  const fromCatalog = await findCatalogRecipe(id);
  if (fromCatalog) return fromCatalog;

  const rows = await sql<Omit<Blueprint, "materials">>(
    `select id, name, kind, description, is_seed, created_at, updated_at
     from blueprints where id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const materials = await loadMaterials([id]);
  return { ...row, materials: materials.get(id) ?? [] };
}

export async function createBlueprint(
  input: BlueprintInput,
): Promise<Blueprint> {
  const name = input.name.trim();
  if (!name) throw new Error("Blueprint name is required.");
  if (input.kind !== "blueprint" && input.kind !== "wikelo") {
    throw new Error("Kind must be blueprint or wikelo.");
  }
  const materials = input.materials
    .map((m) => ({
      materialName: m.materialName.trim(),
      quantityPerCraft: m.quantityPerCraft,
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

  const id = randomUUID();
  await sql(
    `insert into blueprints (id, name, kind, description, is_seed)
     values ($1, $2, $3, $4, false)`,
    [id, name, input.kind, input.description?.trim() || null],
  );
  for (const material of materials) {
    await sql(
      `insert into blueprint_materials (id, blueprint_id, material_name, quantity_per_craft)
       values ($1, $2, $3, $4)`,
      [randomUUID(), id, material.materialName, material.quantityPerCraft],
    );
  }
  const created = await getBlueprint(id);
  if (!created) throw new Error("Failed to create blueprint.");
  return created;
}

export async function deleteBlueprint(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from blueprints where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}

export async function planCraft(
  blueprintId: string,
  quantity: number,
): Promise<CraftPlan> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Quantity must be a positive whole number.");
  }
  const blueprint = await getBlueprint(blueprintId);
  if (!blueprint) throw new Error("Blueprint not found.");
  if (blueprint.materials.length === 0) {
    throw new Error("Blueprint has no materials configured.");
  }

  const available = await getAvailableMap();
  const materials: MaterialNeed[] = blueprint.materials.map((mat) => {
    const needed = mat.quantity_per_craft * quantity;
    const have = available.get(mat.material_name.toLowerCase()) ?? 0;
    const missing = Math.max(0, needed - have);
    return {
      material_name: mat.material_name,
      needed,
      available: have,
      missing,
    };
  });

  return {
    blueprint,
    quantity,
    materials,
    canCraft: materials.every((m) => m.missing === 0),
  };
}

export async function completeCraft(input: {
  blueprintId: string;
  quantity: number;
  notes?: string;
  visibility?: "private" | "shared";
  sharedOrgSids?: string[];
  ownerDiscordId?: string | null;
}): Promise<CraftCompletion> {
  const plan = await planCraft(input.blueprintId, input.quantity);
  if (!plan.canCraft) {
    const short = plan.materials
      .filter((m) => m.missing > 0)
      .map((m) => `${m.material_name} (need ${m.missing} more)`)
      .join(", ");
    throw new Error(`Not enough inventory: ${short}`);
  }

  const { currentVisibilityContext } = await import("./auth/visibility");
  const ctx = await currentVisibilityContext();
  const visibility = input.visibility === "shared" ? "shared" : "private";
  const sharedOrgSids =
    visibility === "shared"
      ? (input.sharedOrgSids ?? ctx.defaultShare.sharedOrgSids)
      : [];
  const ownerDiscordId = input.ownerDiscordId ?? ctx.discordId;

  const craftId = randomUUID();
  const rows = await sql<CraftCompletion>(
    `insert into craft_completions (
       id, blueprint_id, blueprint_name, quantity, notes,
       owner_discord_id, visibility, shared_org_sids
     ) values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id, blueprint_id, blueprint_name, quantity, notes, completed_at,
               owner_discord_id, visibility, shared_org_sids`,
    [
      craftId,
      plan.blueprint.id,
      plan.blueprint.name,
      plan.quantity,
      input.notes?.trim() || null,
      ownerDiscordId,
      visibility,
      sharedOrgSids,
    ],
  );

  for (const material of plan.materials) {
    await sql(
      `insert into craft_material_usage (id, craft_id, material_name, quantity_used)
       values ($1, $2, $3, $4)`,
      [randomUUID(), craftId, material.material_name, material.needed],
    );
  }

  if (plan.blueprint.kind === "blueprint") {
    await createStockItem(
      {
        itemName: plan.blueprint.name,
        category: "crafted",
        quantity: plan.quantity,
        visibility,
        sharedOrgSids,
        ownerDiscordId,
      },
      craftId,
    );
  }

  return rows[0];
}

export async function listCraftCompletions(): Promise<CraftCompletion[]> {
  const { currentVisibilityContext, visibilityWhere } = await import(
    "./auth/visibility"
  );
  const ctx = await currentVisibilityContext();
  const filter = visibilityWhere("craft_completions", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
  });
  return sql<CraftCompletion>(
    `select id, blueprint_id, blueprint_name, quantity, notes, completed_at,
            owner_discord_id, visibility, shared_org_sids
     from craft_completions
     where ${filter.clause}
     order by completed_at desc`,
    filter.params,
  );
}

export async function deleteCraftCompletion(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from craft_completions where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}
