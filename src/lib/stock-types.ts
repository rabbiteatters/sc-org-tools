export type StockCategory = "material" | "loot" | "crafted";

export const STOCK_CATEGORIES: { value: StockCategory; label: string }[] = [
  { value: "material", label: "Material" },
  { value: "loot", label: "Loot" },
  { value: "crafted", label: "Crafted" },
];

/** A hand-counted line of storage: loot, crafted output or a material. */
export type StockItem = {
  id: string;
  item_name: string;
  category: StockCategory;
  quantity: number;
  /** Crewmate holding it, or null when it sits with the org. */
  holder_id: string | null;
  /** Holder offers it to other guild members. */
  shared: boolean;
  /** Craft that produced this line, removed together with that craft. */
  craft_id: string | null;
  notes: string | null;
  owner_discord_id?: string | null;
  visibility?: "private" | "shared";
  shared_org_sids?: string[] | null;
  created_at: string;
  updated_at: string;
};

export type StockItemInput = {
  itemName: string;
  category: StockCategory;
  quantity: number;
  holderId?: string | null;
  shared?: boolean;
  notes?: string;
  visibility?: "private" | "shared";
  sharedOrgSids?: string[];
  ownerDiscordId?: string | null;
};

/** Which table a holding lives in. */
export type HoldingKind = "stock" | "entry";

/** One line of storage a crewmate can hold and share. */
export type Holding = {
  kind: HoldingKind;
  id: string;
  itemName: string;
  category: StockCategory;
  quantity: number;
  holderId: string | null;
  shared: boolean;
  /** Short origin label such as "Mined", "Picked up", "Crafted". */
  origin: string;
  notes: string | null;
};
