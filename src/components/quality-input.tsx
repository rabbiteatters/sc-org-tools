"use client";

import {
  QUALITY_BANDS,
  QUALITY_MAX,
  bandLabel,
  bandTone,
  bandTrackGradient,
  clampQuality,
  bandForQuality,
  formatBandRange,
  matchOreQuality,
  oreValueForBand,
  type OreQualityEntry,
} from "@/lib/ore-quality-types";

import { PICKED_UP_QUALITIES } from "@/lib/mining-types";

type QualityInputProps = {
  value: string;
  onChange: (value: string) => void;
  ore: OreQualityEntry | null;
  materialName: string;
  legacyPurity?: number | null;
};

export function QualityInput({
  value,
  onChange,
  ore,
  materialName,
  legacyPurity,
}: QualityInputProps) {
  const parsed = value.trim() === "" ? null : Number(value);
  const valid = parsed != null && Number.isFinite(parsed);
  const quality = valid ? clampQuality(parsed) : null;
  const match = quality != null ? matchOreQuality(quality, ore) : null;
  const oreName = ore?.name ?? (materialName.trim() || "this ore");

  return (
    <div className="field field-span quality-field">
      <span>Quality (0–1000)</span>
      <div className="quality-input-row">
        <input
          name="quality"
          type="number"
          inputMode="numeric"
          step="1"
          min="0"
          max={QUALITY_MAX}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="710"
          aria-label="Quality value 0 to 1000"
        />
        <input
          type="range"
          className={`quality-slider ${bandTone(match?.band.band)}`}
          style={{ "--band-track": bandTrackGradient() } as React.CSSProperties}
          min="0"
          max={QUALITY_MAX}
          step="1"
          value={quality ?? 0}
          onChange={(event) => onChange(event.target.value)}
          aria-label="Quality slider"
        />
        {match ? (
          <span
            className={`band-badge ${bandTone(match.band.band)} band-badge-lg`}
            data-testid="live-band"
          >
            <span className="band-badge-band">{bandLabel(match.band.band)}</span>
            <span className="band-badge-value">{quality}</span>
          </span>
        ) : (
          <span className="band-badge band-badge-empty band-badge-lg">B–</span>
        )}
      </div>

      <div
        className="band-chip-row"
        role="group"
        aria-label={`Quality bands for ${oreName}`}
      >
        {QUALITY_BANDS.map((band) => {
          const oreValue = ore ? oreValueForBand(ore, band.band) : null;
          const target = oreValue ?? band.min;
          const active = match?.band.band === band.band;
          return (
            <button
              key={band.band}
              type="button"
              className={`band-chip ${bandTone(band.band)}${active ? " active" : ""}`}
              onClick={() => onChange(String(target))}
              title={
                oreValue != null
                  ? `${oreName} band ${band.band}: raw ${formatBandRange(band)} → quality ${oreValue}`
                  : `Band ${band.band}: quality ${formatBandRange(band)}`
              }
            >
              <span className="band-chip-label">{bandLabel(band.band)}</span>
              <span className="band-chip-value">
                {oreValue ?? formatBandRange(band)}
              </span>
            </button>
          );
        })}
      </div>

      <p className="quality-hint" role="status">
        {match ? (
          <>
            <strong>Band {match.band.band}</strong> of 8 (quality{" "}
            {formatBandRange(match.band)}
            {match.oreValue != null ? (
              <>
                ) ·{" "}
                {match.exact ? (
                  <>
                    exactly {oreName}&apos;s in-game value
                  </>
                ) : (
                  <>
                    {oreName} drops at <strong>{match.oreValue}</strong> in this
                    band
                  </>
                )}
              </>
            ) : (
              <>
                ) · no per-ore table for {oreName}; band uses the shared cut-offs
              </>
            )}
          </>
        ) : (
          <>
            Enter the in-game quality value. Bands 1–8 share the same cut-offs;
            each ore maps every band to its own value.
          </>
        )}
        {legacyPurity != null ? (
          <>
            {" "}
            <span className="quality-legacy-note">
              Legacy purity {legacyPurity}% is not a 0–1000 quality; set the
              in-game value
              {quality == null
                ? ` (≈${Math.round(legacyPurity * 10)} if it was a percent of 1000)`
                : ""}
              .
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}

export function PickedUpQualityInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field field-span quality-field">
      <span>Quality of the picked up item</span>
      <input type="hidden" name="quality" value={value} required />
      <div
        className="picked-up-choices"
        role="radiogroup"
        aria-label="Picked up quality"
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
      <p className="quality-hint" role="status">
        {value === ""
          ? "Pick the quality shown on the item: 0 or 500. Picked up items skip the per-ore band values."
          : `Picked up at quality ${value}.`}
      </p>
    </div>
  );
}
