import { BandBadge } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import { classifyMaterialForm } from "@/lib/material-form";
import {
  classifyMaterialRarity,
  rarityLabel,
  type MaterialRarity,
} from "@/lib/material-rarity";
import type { MinablesPayload } from "@/lib/minable-types";
import type { MiningEntry } from "@/lib/mining-types";

const RARITY_RANK: Record<MaterialRarity, number> = {
  unknown: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

type StockRow = {
  name: string;
  rarity: MaterialRarity;
  inStock: boolean;
  /** Highest ore quality logged for this material, null if none. */
  bestQuality: number | null;
  /** Quantity logged at that quality, capped at what is left in stock. */
  bestQuantity: number;
};

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/**
 * Every refined material and gem (the full catalog plus anything logged under
 * another name), with its highest stored quality and the quantity at it.
 */
function buildGroups(
  minables: MinablesPayload,
  inventory: InventoryRow[],
  entries: MiningEntry[],
) {
  const entriesByMaterial = new Map<string, MiningEntry[]>();
  for (const entry of entries) {
    const key = entry.material_name.toLowerCase();
    entriesByMaterial.set(key, [...(entriesByMaterial.get(key) ?? []), entry]);
  }
  const stockByMaterial = new Map<string, number>();
  for (const row of inventory) {
    stockByMaterial.set(row.material_name.toLowerCase(), row.available_quantity);
  }

  const names = new Map<string, string>();
  for (const material of minables.materials) {
    if (material.form === "raw") continue;
    names.set(material.name.toLowerCase(), material.name);
  }
  for (const row of inventory) {
    const key = row.material_name.toLowerCase();
    if (names.has(key)) continue;
    if (classifyMaterialForm({ name: row.material_name }) === "raw") continue;
    names.set(key, row.material_name);
  }

  const groups: Record<"refined" | "gem", StockRow[]> = { refined: [], gem: [] };
  for (const [key, name] of names) {
    const form = classifyMaterialForm({ name });
    if (form === "raw") continue;
    const stock = Math.max(stockByMaterial.get(key) ?? 0, 0);
    const own = entriesByMaterial.get(key) ?? [];
    const qualities = own
      .map((entry) => entry.ore_quality)
      .filter((value): value is number => value != null);
    const inStock = stock > 0;
    const bestQuality =
      inStock && qualities.length > 0 ? Math.max(...qualities) : null;
    const atBest =
      bestQuality == null
        ? stock
        : own
            .filter((entry) => entry.ore_quality === bestQuality)
            .reduce((sum, entry) => sum + entry.quantity, 0);
    groups[form].push({
      name,
      rarity: classifyMaterialRarity(name),
      inStock,
      bestQuality,
      bestQuantity: Math.min(atBest, stock),
    });
  }
  for (const rows of Object.values(groups)) {
    rows.sort(
      (a, b) =>
        RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] ||
        a.name.localeCompare(b.name),
    );
  }
  return groups;
}

function StockGroup({ title, rows }: { title: string; rows: StockRow[] }) {
  const inStock = rows.filter((row) => row.inStock).length;
  return (
    <section className="stock-group" aria-label={`${title} in storage`}>
      <h3 className="stock-group-title">
        {title}{" "}
        <span className="stock-group-count">
          {inStock}/{rows.length} in storage
        </span>
      </h3>
      <ul className="stock-grid">
        {rows.map((row) => (
          <li
            key={row.name}
            className={row.inStock ? "stock-cell" : "stock-cell stock-cell-empty"}
          >
            <a
              className="stock-name storage-link"
              href={`#storage/${encodeURIComponent(row.name)}`}
              title={`${row.name} (${rarityLabel(row.rarity)})`}
            >
              <span
                className={`stock-dot rarity-badge-${row.rarity}`}
                aria-hidden="true"
              />
              {row.name}
            </a>
            <span className="stock-quality">
              {row.bestQuality != null ? (
                <BandBadge quality={row.bestQuality} />
              ) : (
                "–"
              )}
            </span>
            <span className="stock-qty">
              {row.inStock ? formatQty(row.bestQuantity) : "0"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StockLists({
  minables,
  inventory,
  entries,
}: {
  minables: MinablesPayload;
  inventory: InventoryRow[];
  entries: MiningEntry[];
}) {
  const groups = buildGroups(minables, inventory, entries);
  return (
    <div
      className="stock-lists"
      data-testid="stock-lists"
      title="Each cell: material, highest quality in storage, quantity at that quality (never more than what is left after crafts). Dimmed means none in storage."
    >
      <StockGroup title="Refined" rows={groups.refined} />
      <StockGroup title="Gems" rows={groups.gem} />
    </div>
  );
}