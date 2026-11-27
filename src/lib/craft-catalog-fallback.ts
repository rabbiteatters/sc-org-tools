import type { Blueprint } from "./blueprint-types";

const stamp = "1970-01-01T00:00:00.000Z";

/** Bundled seed recipes used only when Star Citizen Wiki is unreachable. */
export const FALLBACK_CRAFT_RECIPES: Blueprint[] = [
  {
    id: "bp-quantanium-refine",
    name: "Quantanium Stabilize & Refine",
    kind: "blueprint",
    description:
      "Fallback seed — Stabilize volatile Quantanium and refine for market or manufacture.",
    is_seed: true,
    created_at: stamp,
    updated_at: stamp,
    materials: [
      {
        id: "bpm-qr-1",
        blueprint_id: "bp-quantanium-refine",
        material_name: "Quantanium",
        quantity_per_craft: 16,
      },
    ],
  },
  {
    id: "bp-compboard",
    name: "CompBoard Assembly",
    kind: "blueprint",
    description:
      "Fallback seed — Common industrial component board from refined metals.",
    is_seed: true,
    created_at: stamp,
    updated_at: stamp,
    materials: [
      {
        id: "bpm-cb-1",
        blueprint_id: "bp-compboard",
        material_name: "Aluminum",
        quantity_per_craft: 20,
      },
      {
        id: "bpm-cb-2",
        blueprint_id: "bp-compboard",
        material_name: "Copper",
        quantity_per_craft: 12,
      },
      {
        id: "bpm-cb-3",
        blueprint_id: "bp-compboard",
        material_name: "Titanium",
        quantity_per_craft: 8,
      },
    ],
  },
  {
    id: "bp-power-plant-kit",
    name: "Power Plant Repair Kit",
    kind: "blueprint",
    description:
      "Fallback seed — Field kit for mid-size ship power plant servicing.",
    is_seed: true,
    created_at: stamp,
    updated_at: stamp,
    materials: [
      {
        id: "bpm-pp-1",
        blueprint_id: "bp-power-plant-kit",
        material_name: "Tungsten",
        quantity_per_craft: 15,
      },
      {
        id: "bpm-pp-2",
        blueprint_id: "bp-power-plant-kit",
        material_name: "Agricium",
        quantity_per_craft: 6,
      },
      {
        id: "bpm-pp-3",
        blueprint_id: "bp-power-plant-kit",
        material_name: "Copper",
        quantity_per_craft: 10,
      },
    ],
  },
  {
    id: "wk-karna",
    name: "Wikelo — Karna Reward Path",
    kind: "wikelo",
    description:
      "Fallback seed — Wikelo-style material turn-in. Prefer live Wiki missions when available.",
    is_seed: true,
    created_at: stamp,
    updated_at: stamp,
    materials: [
      {
        id: "bpm-wk-1",
        blueprint_id: "wk-karna",
        material_name: "Agricium",
        quantity_per_craft: 40,
      },
      {
        id: "bpm-wk-2",
        blueprint_id: "wk-karna",
        material_name: "Tungsten",
        quantity_per_craft: 60,
      },
      {
        id: "bpm-wk-3",
        blueprint_id: "wk-karna",
        material_name: "Diamond",
        quantity_per_craft: 25,
      },
    ],
  },
  {
    id: "wk-demeco",
    name: "Wikelo — Demeco Reward Path",
    kind: "wikelo",
    description:
      "Fallback seed — Confirm live patch values before a big farm.",
    is_seed: true,
    created_at: stamp,
    updated_at: stamp,
    materials: [
      {
        id: "bpm-wk-4",
        blueprint_id: "wk-demeco",
        material_name: "Bexalite",
        quantity_per_craft: 35,
      },
      {
        id: "bpm-wk-5",
        blueprint_id: "wk-demeco",
        material_name: "Taranite",
        quantity_per_craft: 30,
      },
      {
        id: "bpm-wk-6",
        blueprint_id: "wk-demeco",
        material_name: "Gold",
        quantity_per_craft: 20,
      },
    ],
  },
];
