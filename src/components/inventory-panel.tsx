"use client";

import {
  MaterialBadges,
  MaterialStateList,
  type StateFilter,
} from "@/components/form-split";
import { BandChip } from "@/components/quality-band";
import type { InventoryRow } from "@/lib/inventory";
import {
  formLabel,
  FORM_ORDER,
  type MaterialGroup,
} from "@/lib/material-form";
import type { MaterialQualityStock } from "@/lib/mining-bands";
import { bandTone } from "@/lib/ore-quality-types";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function InventoryRowView({
  group,
  state,
  stockByMaterial,
}: {
  group: MaterialGroup<InventoryRow>;
  state: StateFilter;
  stockByMaterial: Record<string, MaterialQualityStock[]>;
}) {
  const variants = FORM_ORDER.filter(
    (form) => group[form] != null && (state === "all" || state === form),
  ).map((form) => ({ form, row: group[form] as InventoryRow }));
  const stock = variants.flatMap(
    ({ row }) => stockByMaterial[row.material_name.toLowerCase()] ?? [],
  );
  return (
    <>
      <span className="summary-name">
        {group.name}
        {group.isGem ? (
          <span className="stock-gem" role="img" aria-label="Gem">
            ◆
          </span>
        ) : null}
        <MaterialBadges
          name={group.name}
          states={variants.map((variant) => variant.form)}
        />
      </span>
      {variants.map(({ form, row }) => (
        <span key={form} className="summary-stat">
          {variants.length > 1 ? `${formLabel(form)}: ` : ""}available{" "}
          {formatQty(row.available_quantity)} · logged{" "}
          {formatQty(row.mined_quantity)} · used in crafts{" "}
          {formatQty(row.used_quantity)}
        </span>
      ))}
      {stock.length > 0 ? (
        <span className="inventory-bands" aria-label="Stock by quality band">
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
              {band.pickedUpQuantity > 0 ? (
                <span
                  className="source-tag"
                  title="Includes items picked up rather than mined"
                >
                  {band.pickedUpQuantity === band.quantity
                    ? "Picked up"
                    : `Picked up ${formatQty(band.pickedUpQuantity)}`}
                </span>
              ) : null}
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
    <MaterialStateList
      items={rows}
      getName={(row) => row.material_name}
      emptyMessage="Inventory is empty. Add a mining run to stock it."
      renderGroup={(group, state) => (
        <InventoryRowView
          group={group}
          state={state}
          stockByMaterial={stockByMaterial}
        />
      )}
    />
  );
}
