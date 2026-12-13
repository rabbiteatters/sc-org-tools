"use client";

import { FormSplitList, MaterialBadges } from "@/components/form-split";
import { BandChip } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import type { MaterialQualityStock } from "@/lib/mining-bands";
import { bandTone } from "@/lib/ore-quality-types";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function InventoryRowView({
  row,
  stock,
}: {
  row: InventoryRow;
  stock: MaterialQualityStock[];
}) {
  return (
    <>
      <span className="summary-name">
        {row.material_name}
        <MaterialBadges name={row.material_name} />
      </span>
      <span className="summary-stat">
        available {formatQty(row.available_quantity)} · mined{" "}
        {formatQty(row.mined_quantity)} · used in crafts{" "}
        {formatQty(row.used_quantity)}
      </span>
      {stock.length > 0 ? (
        <span className="inventory-bands" aria-label="Mined by quality band">
          {stock.map((band) => (
            <span
              key={band.band}
              className={`inventory-band ${bandTone(band.band)}`}
              title={
                band.qualities.length > 0
                  ? `Quality ${band.qualities.join(", ")}`
                  : "Recorded as purity %"
              }
            >
              <BandChip band={band.band} />
              {band.qualities.length > 0 ? (
                <span className="inventory-band-quality">
                  {band.qualities.join(" / ")}
                </span>
              ) : null}
              <span className="inventory-band-qty">
                ×{formatQty(band.quantity)}
              </span>
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
}

export function InventoryPanel({
  rows,
  stockByMaterial,
}: {
  rows: InventoryRow[];
  stockByMaterial: Record<string, MaterialQualityStock[]>;
}) {
  return (
    <FormSplitList
      items={rows}
      getName={(row) => row.material_name}
      emptyMessage="Inventory is empty. Add a mining run to stock it."
      renderItem={(row) => (
        <InventoryRowView
          row={row}
          stock={stockByMaterial[row.material_name.toLowerCase()] ?? []}
        />
      )}
    />
  );
}
