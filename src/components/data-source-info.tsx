"use client";

import { useEffect, useId, useRef, useState } from "react";

import { MinablesStatusBanner } from "@/components/material-selector";
import { OreQualityStatusBanner } from "@/components/quality-band";
import type { MinablesPayload } from "@/lib/minable-types";
import type { OreQualityPayload } from "@/lib/ore-quality-types";

const SEVERITY = { live: 0, cached: 1, fallback: 2 } as const;

export function DataSourceInfo({
  minables,
  oreQuality,
}: {
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const worst = [minables.source, oreQuality.source].reduce((a, b) =>
    (SEVERITY[b as keyof typeof SEVERITY] ?? 0) > (SEVERITY[a as keyof typeof SEVERITY] ?? 0) ? b : a,
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="info-popup" ref={rootRef}>
      <button
        type="button"
        className={`info-popup-btn info-popup-${worst}`}
        aria-label="Data sources"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        title="Data sources"
        data-testid="data-source-info"
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      </button>
      {open ? (
        <div className="info-popup-card" id={popupId} role="dialog" aria-label="Data sources">
          <MinablesStatusBanner payload={minables} />
          <OreQualityStatusBanner payload={oreQuality} />
        </div>
      ) : null}
    </div>
  );
}
