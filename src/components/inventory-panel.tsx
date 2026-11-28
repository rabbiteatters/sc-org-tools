"use client";

import { FormSplitList, MaterialBadges } from "@/components/form-split";
import type { InventoryRow } from "@/lib/inventory";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function InventoryRowView({ row }: { row: InventoryRow }) {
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
    </>
  );
}

export function InventoryPanel({ rows }: { rows: InventoryRow[] }) {
  return (
    <FormSplitList
      items={rows}
      getName={(row) => row.material_name}
      emptyMessage="Inventory is empty. Log mined materials to stock the org hold."
      renderItem={(row) => <InventoryRowView row={row} />}
    />
  );
}
