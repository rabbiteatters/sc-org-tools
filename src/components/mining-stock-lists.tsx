import { BandBadge } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import { classifyMaterialForm, type MaterialForm } from "@/lib/material-form";
import {
  classifyMaterialRarity,
  rarityLabel,
  type MaterialRarity,
} from "@/lib/material-rarity";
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
  /** Highest ore quality logged for this material, null if none. */
  bestQuality: number | null;
  /** Quantity logged at that quality, capped at what is left in stock. */
  bestQuantity: number;
};

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/** Refined and gem materials in stock, with their highest quality and its quantity. */
function buildGroups(inventory: InventoryRow[], entries: MiningEntry[]) {
  const byMaterial = new Map<string, MiningEntry[]>();
  for (const entry of entries) {
    const key = entry.material_name.toLowerCase();
    byMaterial.set(key, [...(byMaterial.get(key) ?? []), entry]);
  }

  const groups: Record<"refined" | "gem", StockRow[]> = { refined: [], gem: [] };
  for (const row of inventory) {
    if (row.available_quantity <= 0) continue;
    const form: MaterialForm = classifyMaterialForm({ name: row.material_name });
    if (form === "raw") continue;
    const own = byMaterial.get(row.material_name.toLowerCase()) ?? [];
    const qualities = own
      .map((entry) => entry.ore_quality)
      .filter((value): value is number => value != null);
    const bestQuality = qualities.length > 0 ? Math.max(...qualities) : null;
    const atBest =
      bestQuality == null
        ? row.available_quantity
        : own
            .filter((entry) => entry.ore_quality === bestQuality)
            .reduce((sum, entry) => sum + entry.quantity, 0);
    groups[form].push({
      name: row.material_name,
      rarity: classifyMaterialRarity(row.material_name),
      bestQuality,
      bestQuantity: Math.min(atBest, row.available_quantity),
    });
  }
  for (const rows of Object.values(groups)) {
    rows.sort(
      (a, b) =>
        RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] ||
        (b.bestQuality ?? -1) - (a.bestQuality ?? -1) ||
        a.name.localeCompare(b.name),
    );
  }
  return groups;
}

function StockTable({ title, rows }: { title: string; rows: StockRow[] }) {
  return (
    <section className="stock-group" aria-label={`${title} in storage`}>
      <h2 className="stock-group-title">
        {title} <span className="stock-group-count">{rows.length}</span>
      </h2>
      {rows.length === 0 ? (
        <p className="empty-state compact">None in storage.</p>
      ) : (
        <table className="data-table stock-table">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Best quality</th>
              <th scope="col" className="num">
                Qty
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td>
                  <a
                    className="storage-link"
                    href={`#storage/${encodeURIComponent(row.name)}`}
                  >
                    {row.name}
                  </a>
                  <span
                    className={`stock-dot rarity-badge-${row.rarity}`}
                    title={rarityLabel(row.rarity)}
                    role="img"
                    aria-label={rarityLabel(row.rarity)}
                  />
                </td>
                <td>
                  {row.bestQuality != null ? (
                    <BandBadge quality={row.bestQuality} />
                  ) : (
                    "–"
                  )}
                </td>
                <td className="num">{formatQty(row.bestQuantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function StockLists({
  inventory,
  entries,
}: {
  inventory: InventoryRow[];
  entries: MiningEntry[];
}) {
  const groups = buildGroups(inventory, entries);
  return (
    <div
      className="stock-lists"
      data-testid="stock-lists"
      title="Highest quality logged for each material in stock, and the quantity at that quality (never more than what is left after crafts)"
    >
      <StockTable title="Refined" rows={groups.refined} />
      <StockTable title="Gems" rows={groups.gem} />
    </div>
  );
}