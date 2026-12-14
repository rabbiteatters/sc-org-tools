"use client";

import { useEffect, useId, useRef, useState } from "react";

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

/** Row width (px) at which the full band bar fits beside the quantity, so no dropdown is needed. */
const INLINE_BAR_MIN_WIDTH = 560;
/** Below the inline width the bar drops to its own line; below this it becomes a dropdown. */
const STACKED_BAR_MIN_WIDTH = 340;

type LotQualityProps = {
  value: string;
  onChange: (value: string) => void;
  ore: OreQualityEntry | null;
  label: string;
  invalid?: boolean;
};

/**
 * One selection field for a lot's quality: type the 0-1000 value or open the
 * band bar and pick a band, which fills in the ore's own value for that band.
 */
export function LotQualityInput({ value, onChange, ore, label, invalid = false }: LotQualityProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [layout, setLayout] = useState<"inline" | "stacked" | "menu">("menu");
  const inline = layout !== "menu";
  const menuId = useId();
  const parsed = value.trim() === "" ? null : Number(value);
  const quality = parsed != null && Number.isFinite(parsed) ? clampQuality(parsed) : null;
  const band = quality != null ? bandForQuality(quality) : null;
  const oreName = ore?.name ?? "this ore";

  useEffect(() => {
    const row = rootRef.current?.parentElement;
    if (!row) return;
    const measure = () => {
      const width = row.clientWidth;
      setLayout(
        width >= INLINE_BAR_MIN_WIDTH ? "inline" : width >= STACKED_BAR_MIN_WIDTH ? "stacked" : "menu",
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const menuOpen = open;

  const bar = (
    <div className="quality-selector-bar band-chip-row" role={inline ? "radiogroup" : undefined}>
      {QUALITY_BANDS.map((entry) => {
        const oreValue = ore ? oreValueForBand(ore, entry.band) : null;
        const target = oreValue ?? entry.min;
        const active = band?.band === entry.band;
        return (
          <button
            key={entry.band}
            type="button"
            role={inline ? "radio" : undefined}
            aria-checked={inline ? active : undefined}
            data-testid={inline && active ? "live-band" : undefined}
            className={`band-chip ${bandTone(entry.band)}${active ? " active" : ""}`}
            tabIndex={-1}
            data-band={entry.band}
            data-value={target}
            title={
              oreValue != null
                ? `${oreName} band ${entry.band}: quality ${formatBandRange(entry)} → ${oreValue}`
                : `Band ${entry.band}: quality ${formatBandRange(entry)}`
            }
            onClick={() => {
              onChange(String(target));
              setOpen(false);
            }}
          >
            <span className="band-chip-label">{bandLabel(entry.band)}</span>
            <span className="band-chip-value">{oreValue ?? formatBandRange(entry)}</span>
          </button>
        );
      })}
    </div>
  );

  if (inline) {
    return (
      <div
        className={`lot-quality quality-selector quality-selector-inline-bar${
          layout === "stacked" ? " quality-selector-stacked-bar" : ""
        }${invalid ? " is-invalid" : ""}`}
        ref={rootRef}
        role="group"
        aria-label={`Quality bands for ${oreName}`}
      >
        <input
          ref={inputRef}
          type="number"
          inputMode="numeric"
          step="1"
          min="0"
          max={QUALITY_MAX}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="visually-hidden"
          aria-label={`Quality 0 to 1000 for ${label}`}
          aria-invalid={invalid || undefined}
          data-testid="lot-quality"
        />
        {bar}
      </div>
    );
  }

  return (
      <div
        className="lot-quality quality-selector"
        ref={rootRef}
        onBlur={(event) => {
          if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <div
          className={invalid ? "quality-selector-control is-invalid" : "quality-selector-control"}
          onClick={() => {
            setOpen(true);
            inputRef.current?.focus();
          }}
        >
          <input
            ref={inputRef}
            type="number"
            inputMode="numeric"
            step="1"
            min="0"
            max={QUALITY_MAX}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={() => setOpen(true)}
            placeholder="710"
            role="combobox"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            aria-controls={menuOpen ? menuId : undefined}
            aria-label={`Quality 0 to 1000 for ${label}`}
            aria-invalid={invalid || undefined}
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
          <button
            type="button"
            className="quality-selector-caret"
            aria-label={`Quality bands for ${label}`}
            aria-expanded={menuOpen}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              setOpen((current) => !current);
            }}
          >
            ▾
          </button>
        </div>
        {menuOpen ? (
          <div
            className="quality-selector-menu"
            id={menuId}
            role="group"
            aria-label={`Quality bands for ${oreName}`}
            onMouseDown={(event) => event.preventDefault()}
          >
            {bar}
            <p className="quality-hint">
              {ore
                ? `${oreName}: each band shows its in-game quality value.`
                : "Shared band cut-offs; pick a band or type the in-game quality."}
            </p>
          </div>
        ) : null}
      </div>
  );
}

/** Picked up items only come at quality 0 or 500. */
export function LotPickedUpQuality({
  value,
  onChange,
  label,
  invalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid?: boolean;
}) {
  return (
    <div
      className={invalid ? "lot-quality picked-up-choices is-invalid" : "lot-quality picked-up-choices"}
      aria-invalid={invalid || undefined}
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
