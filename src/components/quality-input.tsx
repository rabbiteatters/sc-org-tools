"use client";

import {
  QUALITY_BANDS,
  QUALITY_MAX,
  bandForQuality,
  bandLabel,
  bandTone,
  clampQuality,
  formatBandRange,
  oreValueForBand,
  type OreQualityEntry,
} from "@/lib/ore-quality-types";
import { PICKED_UP_QUALITIES } from "@/lib/mining-types";

type LotQualityProps = {
  value: string;
  onChange: (value: string) => void;
  ore: OreQualityEntry | null;
  label: string;
};

/**
 * Compact quality field for one lot: the 0-1000 value, its live band and a
 * band picker that fills in the ore's own in-game value for that band.
 */
export function LotQualityInput({ value, onChange, ore, label }: LotQualityProps) {
  const parsed = value.trim() === "" ? null : Number(value);
  const quality = parsed != null && Number.isFinite(parsed) ? clampQuality(parsed) : null;
  const band = quality != null ? bandForQuality(quality) : null;
  const oreName = ore?.name ?? "this ore";

  return (
    <div className="lot-quality">
      <input
        type="number"
        inputMode="numeric"
        step="1"
        min="0"
        max={QUALITY_MAX}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="710"
        aria-label={`Quality 0 to 1000 for ${label}`}
        data-testid="lot-quality"
      />
      {band ? (
        <span
          className={`band-badge ${bandTone(band.band)}`}
          data-testid="live-band"
          title={`Band ${band.band} (${formatBandRange(band)})`}
        >
          <span className="band-badge-band">{bandLabel(band.band)}</span>
        </span>
      ) : (
        <span className="band-badge band-badge-empty">B–</span>
      )}
      <select
        className="lot-band-select"
        aria-label={`Quality band for ${label}`}
        value=""
        onChange={(event) => {
          if (event.target.value !== "") onChange(event.target.value);
        }}
      >
        <option value="">Band…</option>
        {QUALITY_BANDS.map((entry) => {
          const oreValue = ore ? oreValueForBand(ore, entry.band) : null;
          return (
            <option key={entry.band} value={oreValue ?? entry.min}>
              {bandLabel(entry.band)} · {oreValue ?? formatBandRange(entry)}
              {oreValue != null ? ` (${oreName})` : ""}
            </option>
          );
        })}
      </select>
    </div>
  );
}

/** Picked up items only come at quality 0 or 500. */
export function LotPickedUpQuality({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div
      className="lot-quality picked-up-choices"
      role="radiogroup"
      aria-label={`Picked up quality for ${label}`}
    >
      {PICKED_UP_QUALITIES.map((quality) => {
        const band = bandForQuality(quality);
        const active = value === String(quality);
        return (
          <button
            key={quality}
            type="button"
            role="radio"
            aria-checked={active}
            className={`band-chip picked-up-choice ${bandTone(band.band)}${active ? " active" : ""}`}
            onClick={() => onChange(String(quality))}
            data-quality={quality}
          >
            <span className="band-chip-label">{bandLabel(band.band)}</span>
            <span className="band-chip-value">{quality}</span>
          </button>
        );
      })}
    </div>
  );
}
