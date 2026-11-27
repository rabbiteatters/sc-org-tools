import type { InventoryRow } from "@/lib/inventory";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function InventoryPanel({ rows }: { rows: InventoryRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="empty-state">
        Inventory is empty. Log mined materials to stock the org hold.
      </p>
    );
  }

  return (
    <ul className="summary-table">
      {rows.map((row) => (
        <li key={row.material_name}>
          <span className="summary-name">{row.material_name}</span>
          <span className="summary-stat">
            available {formatQty(row.available_quantity)} · mined{" "}
            {formatQty(row.mined_quantity)} · used in crafts{" "}
            {formatQty(row.used_quantity)}
          </span>
        </li>
      ))}
    </ul>
  );
}
