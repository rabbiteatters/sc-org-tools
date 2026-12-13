import { BandBadge } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import {
  classifyMaterialRarity,
  rarityLabel,
  type MaterialRarity,
} from "@/lib/material-rarity";
import type { MiningEntry } from "@/lib/mining-types";

const RARE_PLUS: MaterialRarity[] = ["rare", "epic", "legendary"];

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function RarityBadge({ rarity }: { rarity: MaterialRarity }) {
  return (
    <span className={`rarity-badge rarity-badge-${rarity}`}>
      {rarityLabel(rarity)}
    </span>
  );
}

/** Current stock (logged minus crafted) of Rare, Epic and Legendary materials. */
function rarePlusStock(inventory: InventoryRow[]) {
  const byRarity = new Map<MaterialRarity, number>(
    RARE_PLUS.map((rarity) => [rarity, 0]),
  );
  const materials: { name: string; rarity: MaterialRarity; quantity: number }[] =
    [];
  for (const row of inventory) {
    if (row.available_quantity <= 0) continue;
    const rarity = classifyMaterialRarity(row.material_name);
    if (!byRarity.has(rarity)) continue;
    byRarity.set(rarity, (byRarity.get(rarity) ?? 0) + row.available_quantity);
    materials.push({
      name: row.material_name,
      rarity,
      quantity: row.available_quantity,
    });
  }
  materials.sort((a, b) => b.quantity - a.quantity);
  const total = [...byRarity.values()].reduce((sum, qty) => sum + qty, 0);
  return { total, byRarity, materials };
}

export function MiningStats({
  entries,
  inventory,
}: {
  entries: MiningEntry[];
  inventory: InventoryRow[];
}) {
  const totalQuantity = entries.reduce((sum, entry) => sum + entry.quantity, 0);
  const qualities = entries
    .map((entry) => entry.ore_quality)
    .filter((value): value is number => value != null);
  const avgQuality =
    qualities.length > 0
      ? qualities.reduce((sum, value) => sum + value, 0) / qualities.length
      : null;
  const pickedUp = entries.filter((entry) => entry.source === "picked_up").length;
  const rare = rarePlusStock(inventory);

  return (
    <dl className="stat-strip" aria-label="Mining totals">
      <div className="stat">
        <dt>Entries</dt>
        <dd>{entries.length}</dd>
      </div>
      <div className="stat">
        <dt>Total quantity logged</dt>
        <dd>{formatQty(totalQuantity)}</dd>
      </div>
      <div className="stat">
        <dt>Average quality</dt>
        <dd>
          {avgQuality != null ? (
            <BandBadge quality={Math.round(avgQuality)} />
          ) : (
            "–"
          )}
        </dd>
      </div>
      <div className="stat">
        <dt>Picked up</dt>
        <dd>{pickedUp}</dd>
      </div>
      <div
        className="stat stat-rare"
        data-testid="rare-plus-stat"
        title="Current stock: logged quantity minus materials used in crafts"
      >
        <dt>Rare and above in storage</dt>
        <dd>
          {formatQty(rare.total)}
          <span className="stat-breakdown">
            {RARE_PLUS.map((rarity) => (
              <span key={rarity} className="stat-breakdown-item">
                <RarityBadge rarity={rarity} />
                {formatQty(rare.byRarity.get(rarity) ?? 0)}
              </span>
            ))}
          </span>
        </dd>
        {rare.materials.length > 0 ? (
          <dd className="stat-details-row">
            <details className="stat-details">
              <summary>Show materials</summary>
              <ul>
                {rare.materials.map((material) => (
                  <li key={material.name}>
                    <span>{material.name}</span>
                    <RarityBadge rarity={material.rarity} />
                    <span className="stat-details-qty">
                      {formatQty(material.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </dd>
        ) : null}
      </div>
    </dl>
  );
}