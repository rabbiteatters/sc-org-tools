import type { CraftCompletion, Blueprint } from "@/lib/blueprint-types";
import type { Crewmate } from "@/lib/faction-types";
import type { MiningEntry } from "@/lib/mining-types";
import type { StockItem } from "@/lib/stock-types";
import type { PreviewReputation, PreviewState, PreviewUsage } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function emptyState(): PreviewState {
  return {
    version: 1,
    mining: [],
    blueprints: [] as Blueprint[],
    crafts: [] as CraftCompletion[],
    usage: [] as PreviewUsage[],
    stock: [] as StockItem[],
    crewmates: [] as Crewmate[],
    reputations: [] as PreviewReputation[],
    settings: { baseLocation: null },
  };
}

type HaulSeed = {
  material: string;
  type: string;
  quantity: number;
  /** Purity-style 0-100 score; seeded as quality x10 (0-1000) unless `legacy`. */
  quality: number;
  /** Looted rather than mined; `quality` is then x10 of 0 or 50 (quality 0 or 500). */
  pickedUp?: boolean;
  legacy?: boolean;
  location: string;
  session: string;
  notes?: string;
  daysAgo: number;
  /** Lots with the same run key are one entry (a run/session with several lots). */
  run?: string;
};

const HAULS: HaulSeed[] = [
  { material: "Iron", type: "Refined · Metal", quantity: 40, quality: 82, location: "Aaron Halo", session: "Halo haul night", daysAgo: 9, run: "halo" },
  { material: "Iron", type: "Refined · Metal", quantity: 12, quality: 64, location: "Aaron Halo", session: "Halo haul night", daysAgo: 9, run: "halo" },
  { material: "Tungsten", type: "Refined · Metal", quantity: 24, quality: 77, location: "Aaron Halo", session: "Halo haul night", daysAgo: 9, run: "halo" },
  { material: "Ouratite", type: "Raw · Minteral", quantity: 6, quality: 91, location: "Yela belt", session: "Yela sprint", notes: "Lucky cluster near Grim HEX.", daysAgo: 7 },
  { material: "Agricium", type: "Refined · Metal", quantity: 18, quality: 68, location: "Daymar", session: "Surface run", daysAgo: 6, run: "surface" },
  { material: "Copper", type: "Refined · Metal", quantity: 22, quality: 54, legacy: true, location: "Daymar", session: "Surface run", daysAgo: 6, run: "surface" },
  { material: "Titanium", type: "Refined · Metal", quantity: 15, quality: 63, location: "Cellin", session: "Moon hop", daysAgo: 5 },
  { material: "Taranite", type: "Refined · Mineral", quantity: 9, quality: 88, location: "Pyro belt", session: "Pyro scout", daysAgo: 4, run: "pyro" },
  { material: "Quantainium (Raw)", type: "Raw · Mineral", quantity: 12, quality: 95, location: "Pyro belt", session: "Pyro scout", notes: "Hauled before it destabilised.", daysAgo: 4, run: "pyro" },
  { material: "Gold (Ore)", type: "Raw · Metal", quantity: 8, quality: 71, location: "Lyria", session: "Moon hop", daysAgo: 3 },
  { material: "Hadanite", type: "Refined · Mineral", quantity: 5, quality: 86, location: "Aberdeen", session: "Gem hunt", daysAgo: 2 },
  { material: "Aslarite", type: "Refined · Mineral", quantity: 14, quality: 59, location: "Wala", session: "Gem hunt", daysAgo: 1 },
  { material: "Iron", type: "Refined · Metal", quantity: 16, quality: 74, location: "Daymar", session: "Surface run", daysAgo: 1 },
  { material: "Gold (Ore)", type: "Raw · Metal", quantity: 3, quality: 50, pickedUp: true, location: "Port Tressler", session: "Wreck salvage", notes: "Looted from a crate.", daysAgo: 1 },
];

const CREW: { name: string; callsign: string; notes: string }[] = [
  { name: "Nova Reyes", callsign: "Skybreaker", notes: "Org lead, pilots the Prospector." },
  { name: "Dax Okoro", callsign: "Hauler", notes: "Cargo and logistics." },
  { name: "Mira Voss", callsign: "Glint", notes: "Gem scanning specialist." },
  { name: "Kade Lindqvist", callsign: "Static", notes: "Bounty and escort wing." },
];

const REPS: {
  crew: number;
  factionId: string;
  factionName: string;
  value: number;
  label: string;
  notes?: string;
}[] = [
  { crew: 0, factionId: "d27efa13-7f10-4b3e-87aa-43759d9301da", factionName: "ArcCorp", value: 16000, label: "Veteran Contractor" },
  { crew: 0, factionId: "569f1e53-a971-462b-abe3-969a8e096ff5", factionName: "Adagio Holdings", value: 2500, label: "Contractor" },
  { crew: 1, factionId: "d27efa13-7f10-4b3e-87aa-43759d9301da", factionName: "ArcCorp", value: 6000, label: "Sr. Contractor", notes: "Grinding hauling contracts." },
  { crew: 2, factionId: "cd2b32d1-0362-41fb-8cfd-d29781daf789", factionName: "Citizens For Prosperity", value: 900, label: "Jr. Contractor" },
  { crew: 3, factionId: "29e65591-d776-49a4-9a98-eb1fd7c51fcc", factionName: "Bounty Hunters Guild", value: 45000, label: "Senior Guild Member" },
  { crew: 3, factionId: "d27efa13-7f10-4b3e-87aa-43759d9301da", factionName: "ArcCorp", value: 800, label: "Jr. Contractor" },
  { crew: 1, factionId: "29e65591-d776-49a4-9a98-eb1fd7c51fcc", factionName: "Bounty Hunters Guild", value: 12000, label: "Guild Member" },
];

const SEED_CRAFT = {
  id: "scw-bp-ac3dc178-0b5d-4a73-9ad6-6ce05e9c2620",
  name: "AD6B Ballistic Gatling",
  uses: [
    ["Iron", 6.74],
    ["Ouratite", 0.67],
    ["Tungsten", 4],
  ] as const,
};

function id(prefix: string, index: number): string {
  return `demo-${prefix}-${index + 1}`;
}

export function buildSeed(now: number): PreviewState {
  const stamp = (offsetMs: number) => new Date(now - offsetMs).toISOString();

  const mining: MiningEntry[] = HAULS.map((haul, index) => ({
    id: id("haul", index),
    run_id: haul.run ? `demo-run-${haul.run}` : id("haul", index),
    material_name: haul.material,
    material_type: haul.type,
    quantity: haul.quantity,
    ore_quality: haul.legacy ? null : haul.quality * 10,
    quality: haul.legacy ? haul.quality : null,
    source: haul.pickedUp ? "picked_up" : "mined",
    location: haul.location,
    session_name: haul.session,
    notes: haul.notes ?? null,
    mined_at: stamp(
      haul.daysAgo * DAY +
        (haul.run ? HAULS.findIndex((other) => other.run === haul.run) : index) * HOUR,
    ),
    created_at: stamp(haul.daysAgo * DAY),
    updated_at: stamp(haul.daysAgo * DAY),
  }));

  const crewmates: Crewmate[] = CREW.map((crew, index) => ({
    id: id("crew", index),
    name: crew.name,
    callsign: crew.callsign,
    notes: crew.notes,
    created_at: stamp(12 * DAY),
    updated_at: stamp(12 * DAY),
  }));

  const reputations: PreviewReputation[] = REPS.map((rep, index) => ({
    id: id("rep", index),
    crewmate_id: id("crew", rep.crew),
    faction_id: rep.factionId,
    faction_name: rep.factionName,
    rep_value: rep.value,
    standing_label: rep.label,
    notes: rep.notes ?? null,
    created_at: stamp(8 * DAY),
    updated_at: stamp(2 * DAY),
  }));

  const craftId = id("craft", 0);
  const crafts: CraftCompletion[] = [
    {
      id: craftId,
      blueprint_id: SEED_CRAFT.id,
      blueprint_name: SEED_CRAFT.name,
      quantity: 1,
      notes: "First org-built gatling for the Prospector escort.",
      completed_at: stamp(3 * DAY),
    },
  ];
  const usage: PreviewUsage[] = SEED_CRAFT.uses.map(([material, qty], index) => ({
    id: id("usage", index),
    craft_id: craftId,
    material_name: material,
    quantity_used: qty,
  }));

  const customStamp = stamp(5 * DAY);
  const blueprints: Blueprint[] = [
    {
      id: id("blueprint", 0),
      name: "Org Starter Cargo Kit",
      kind: "blueprint",
      description: "Demo custom recipe: stock for new crew.",
      is_seed: false,
      created_at: customStamp,
      updated_at: customStamp,
      materials: [
        { id: id("bpmat", 0), blueprint_id: id("blueprint", 0), material_name: "Copper", quantity_per_craft: 10 },
        { id: id("bpmat", 1), blueprint_id: id("blueprint", 0), material_name: "Iron", quantity_per_craft: 8 },
      ],
    },
  ];

  const heldLine = (
    index: number,
    itemName: string,
    category: StockItem["category"],
    quantity: number,
    holder: number | null,
    shared: boolean,
    extra: Partial<StockItem> = {},
  ): StockItem => ({
    id: id("stock", index),
    item_name: itemName,
    category,
    quantity,
    holder_id: holder == null ? null : id("crew", holder),
    shared,
    craft_id: null,
    notes: null,
    created_at: stamp(2 * DAY),
    updated_at: stamp(2 * DAY),
    ...extra,
  });
  const stock: StockItem[] = [
    heldLine(0, SEED_CRAFT.name, "crafted", 1, 0, false, { craft_id: craftId }),
    heldLine(1, "Yormandi Tongue", "loot", 4, 2, true, { notes: "Dropped on Pyro IV." }),
    heldLine(2, "MG Scrip", "loot", 120, 1, true),
    heldLine(3, "Wikelo Favor", "loot", 3, 0, false),
    heldLine(4, "Carinite (Pure)", "material", 2, 3, true),
  ];
  mining[0] = { ...mining[0], holder_id: id("crew", 1), shared: true };

  return {
    version: 1,
    mining,
    blueprints,
    crafts,
    usage,
    stock,
    crewmates,
    reputations,
    settings: { baseLocation: null },
  };
}
