"use client";

import { FormSplitList, MaterialBadges } from "@/components/form-split";
import { BandBadge, BandChip } from "@/components/quality-band";
import { LEGACY_BAND } from "@/lib/mining-bands";
import type { MaterialSummary, QualityBandSummary } from "@/lib/mining-types";
import {
  QUALITY_BANDS,
  bandTone,
  formatBandRange,
} from "@/lib/ore-quality-types";

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function MaterialRow({ row }: { row: MaterialSummary }) {
  return (
    <>
      <span className="summary-name">
        {row.material_name}
        <MaterialBadges name={row.material_name} />
      </span>
      <span className="summary-stat summary-quality-line">
        {formatQty(row.total_quantity)} total ·{" "}
        {row.avg_quality != null ? (
          <>
            avg <BandBadge quality={row.avg_quality} />
            {row.min_quality != null &&
            row.max_quality != null &&
            row.min_quality !== row.max_quality
              ? ` (${Math.round(row.min_quality)}–${Math.round(row.max_quality)})`
              : ""}
          </>
        ) : (
          "no 0–1000 quality recorded"
        )}
        {row.picked_up_count > 0 ? (
          <>
            {" "}
            · {row.picked_up_count} picked up
          </>
        ) : null}
        {row.legacy_count > 0 ? (
          <>
            {" "}
            · {row.legacy_count} legacy % {row.legacy_count === 1 ? "run" : "runs"}
          </>
        ) : null}{" "}
        · {row.entry_count} {row.entry_count === 1 ? "run" : "runs"}
      </span>
    </>
  );
}

export function MiningSummaries({
  byMaterial,
  byBand,
}: {
  byMaterial: MaterialSummary[];
  byBand: QualityBandSummary[];
}) {
  if (byMaterial.length === 0) {
    return null;
  }

  return (
    <div className="summary-grid">
      <section className="summary-block" aria-labelledby="by-material">
        <h3 id="by-material">By material</h3>
        <FormSplitList
          items={byMaterial}
          getName={(row) => row.material_name}
          renderItem={(row) => <MaterialRow row={row} />}
        />
      </section>

      <section className="summary-block" aria-labelledby="by-quality">
        <h3 id="by-quality">By quality band</h3>
        <ul className="summary-table">
          {byBand.map((row) => (
            <li key={row.band} className={bandTone(row.band)}>
              <span className="summary-name">
                <BandChip band={row.band} />{" "}
                <span className="summary-band-range">
                  {row.band === LEGACY_BAND
                    ? "Legacy purity %"
                    : `Quality ${formatBandRange(QUALITY_BANDS[row.band - 1])}`}
                </span>
              </span>
              <span className="summary-stat">
                {formatQty(row.total_quantity)} total · {row.entry_count}{" "}
                {row.entry_count === 1 ? "run" : "runs"}
                {row.picked_up_quantity > 0
                  ? ` · ${formatQty(row.picked_up_quantity)} picked up`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
