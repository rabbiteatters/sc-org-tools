"use client";

import { FormSplitList } from "@/components/form-split";
import {
  classifyMaterialForm,
  formLabel,
} from "@/lib/material-form";
import type { MaterialSummary, QualitySummary } from "@/lib/mining-types";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function MaterialRow({ row }: { row: MaterialSummary }) {
  const form = classifyMaterialForm({ name: row.material_name });
  return (
    <>
      <span className="summary-name">
        {row.material_name}
        <span className={`form-badge form-badge-${form}`}>{formLabel(form)}</span>
      </span>
      <span className="summary-stat">
        {formatQty(row.total_quantity)} total · avg {formatQty(row.avg_quality)}%
        · {row.entry_count} {row.entry_count === 1 ? "haul" : "hauls"}
      </span>
    </>
  );
}

export function MiningSummaries({
  byMaterial,
  byQuality,
}: {
  byMaterial: MaterialSummary[];
  byQuality: QualitySummary[];
}) {
  if (byMaterial.length === 0) {
    return null;
  }

  return (
    <div className="summary-grid">
      <section className="summary-block" aria-labelledby="by-material">
        <h2 id="by-material">By material</h2>
        <FormSplitList
          items={byMaterial}
          getName={(row) => row.material_name}
          renderItem={(row) => <MaterialRow row={row} />}
        />
      </section>

      <section className="summary-block" aria-labelledby="by-quality">
        <h2 id="by-quality">By quality band</h2>
        <ul className="summary-table">
          {byQuality.map((row) => (
            <li key={row.quality_band}>
              <span className="summary-name">{row.quality_band}</span>
              <span className="summary-stat">
                {formatQty(row.total_quantity)} total · {row.entry_count}{" "}
                {row.entry_count === 1 ? "haul" : "hauls"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
