"use client";

import {
  bandLabel,
  bandForQuality,
  bandTone,
  formatBandRange,
  type OreQualityPayload,
} from "@/lib/ore-quality-types";

/** Colored "B4 · 710" pill for a quality value (0-1000). */
export function BandBadge({
  quality,
  className = "",
}: {
  quality: number;
  className?: string;
}) {
  const band = bandForQuality(quality);
  return (
    <span
      className={`band-badge ${bandTone(band.band)} ${className}`.trim()}
      title={`Band ${band.band} (${formatBandRange(band)})`}
    >
      <span className="band-badge-band">{bandLabel(band.band)}</span>
      <span className="band-badge-value">{Math.round(quality)}</span>
    </span>
  );
}

/** Plain band chip (no quality value), also used for the legacy bucket (band 0). */
export function BandChip({ band }: { band: number }) {
  if (band === 0) {
    return <span className={`band-badge band-badge-legacy ${bandTone(0)}`}>
        Legacy %
      </span>;
  }
  return (
    <span className={`band-badge ${bandTone(band)}`}>
      <span className="band-badge-band">{bandLabel(band)}</span>
    </span>
  );
}

export function OreQualityStatusBanner({
  payload,
}: {
  payload: OreQualityPayload;
}) {
  return (
    <p
      className={`minables-status minables-status-${payload.source}`}
      role="status"
    >
      Quality tables: {payload.provider} · {payload.source} · {payload.count}{" "}
      ores
      {payload.gameVersion ? ` · ${payload.gameVersion}` : ""}.{" "}
      {payload.statusMessage}
    </p>
  );
}
