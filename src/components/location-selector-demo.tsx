"use client";

import { useMemo, useState } from "react";
import { LocationSelector } from "@/components/location-selector";
import { CONTEXT_LABELS, CONTEXT_ORDER } from "@/lib/location-groups";
import type { LocationContext, LocationOption } from "@/lib/location-types";

type LocationSelectorDemoProps = {
  locations: LocationOption[];
  statusMessage: string;
  source: string;
};

export function LocationSelectorDemo({
  locations,
  statusMessage,
  source,
}: LocationSelectorDemoProps) {
  const [single, setSingle] = useState("");
  const [singleLocation, setSingleLocation] = useState<
    LocationOption | undefined
  >();
  const [multiIds, setMultiIds] = useState<string[]>([]);
  const [multiLocations, setMultiLocations] = useState<LocationOption[]>([]);
  const [preset, setPreset] = useState<LocationContext | "all">("all");

  const presetKey = String(preset);
  const initialContexts = useMemo(
    () => (preset === "all" ? [] : [preset]),
    [preset],
  );

  return (
    <div className="location-demo-grid">
      <p className="panel-lead">
        Data: {statusMessage} ({source}, {locations.length} locations). Context
        tags are heuristic until a live API supplies them.
      </p>

      <div className="location-demo-preset-row" role="group" aria-label="Demo preset">
        <button
          type="button"
          className={preset === "all" ? "form-filter-btn active" : "form-filter-btn"}
          aria-pressed={preset === "all"}
          onClick={() => setPreset("all")}
        >
          All contexts
        </button>
        {CONTEXT_ORDER.map((ctx) => (
          <button
            key={ctx}
            type="button"
            className={
              preset === ctx ? "form-filter-btn active" : "form-filter-btn"
            }
            aria-pressed={preset === ctx}
            onClick={() => setPreset(ctx)}
          >
            {CONTEXT_LABELS[ctx]} preset
          </button>
        ))}
      </div>

      <section aria-labelledby="demo-single-heading">
        <h3 id="demo-single-heading">Single selection</h3>
        <p className="panel-lead">
          Combobox for forms (ASOP terminal, mining entry, admin default).
          Filters, sort, and optional custom values.
        </p>
        <label className="field">
          <span>Location</span>
          <LocationSelector
            key={`single-${presetKey}`}
            data-testid="demo-location-single"
            value={single}
            onChange={(name, location) => {
              setSingle(name);
              setSingleLocation(location);
            }}
            locations={locations}
            initialContexts={initialContexts}
            placeholder="Search Port Tressler, Lyria, Checkmate…"
          />
        </label>
        <div className="location-demo-output" data-testid="demo-single-output">
          <div>
            <strong>Value:</strong> {single || "(none)"}
          </div>
          <div>
            <strong>Resolved:</strong>{" "}
            {singleLocation
              ? `${singleLocation.name} · ${singleLocation.systemLabel} · ${singleLocation.type} · ${singleLocation.contexts.map((c) => CONTEXT_LABELS[c]).join(", ")}`
              : single
                ? "custom / unmatched"
                : "(none)"}
          </div>
        </div>
      </section>

      <section aria-labelledby="demo-multi-heading">
        <h3 id="demo-multi-heading">Multi selection</h3>
        <p className="panel-lead">
          Checklist-style picks for cargo elevator stops, POI routes, or
          admin location sets. Cap at 5 for this demo.
        </p>
        <label className="field">
          <span>Locations</span>
          <LocationSelector
            key={`multi-${presetKey}`}
            data-testid="demo-location-multi"
            mode="multi"
            selectedIds={multiIds}
            onSelectionChange={(ids, next) => {
              setMultiIds(ids);
              setMultiLocations(next);
            }}
            locations={locations}
            initialContexts={initialContexts}
            maxSelections={5}
            placeholder="Search and toggle locations…"
          />
        </label>
        <div className="location-demo-output" data-testid="demo-multi-output">
          <div>
            <strong>Selected ({multiLocations.length}):</strong>{" "}
            {multiLocations.length
              ? multiLocations.map((location) => location.name).join(", ")
              : "(none)"}
          </div>
        </div>
      </section>
    </div>
  );
}
