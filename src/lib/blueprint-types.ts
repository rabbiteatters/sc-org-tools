export type BlueprintKind = "blueprint" | "wikelo";

export type BlueprintMaterial = {
  id: string;
  blueprint_id: string;
  material_name: string;
  quantity_per_craft: number;
};

export type Blueprint = {
  id: string;
  name: string;
  kind: BlueprintKind;
  description: string | null;
  is_seed: boolean;
  created_at: string;
  updated_at: string;
  materials: BlueprintMaterial[];
};

export type MaterialNeed = {
  material_name: string;
  needed: number;
  available: number;
  missing: number;
};

export type CraftPlan = {
  blueprint: Blueprint;
  quantity: number;
  materials: MaterialNeed[];
  canCraft: boolean;
};

export type CraftCompletion = {
  id: string;
  blueprint_id: string;
  blueprint_name: string;
  quantity: number;
  notes: string | null;
  completed_at: string;
  owner_discord_id?: string | null;
  visibility?: "private" | "shared";
  shared_org_sids?: string[] | null;
};

export type BlueprintInput = {
  name: string;
  kind: BlueprintKind;
  description?: string;
  materials: { materialName: string; quantityPerCraft: number }[];
};
