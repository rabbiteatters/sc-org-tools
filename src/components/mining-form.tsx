"use client";

import { useMiningRoute } from "@/lib/mining-route";
import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition } from "react";
import {
  addMiningEntryAction,
  updateMiningEntryAction,
  type ActionResult,
} from "@/app/actions";
import {
  MaterialSelector,
  MinablesStatusBanner,
} from "@/components/material-selector";
import { LocationSelector } from "@/components/location-selector";
import type { LocationOption } from "@/lib/location-types";
import type { MinablesPayload } from "@/lib/minable-types";
import {
  MINING_SOURCES,
  isPickedUpQuality,
  type MiningEntry,
  type MiningSource,
} from "@/lib/mining-types";
import { classifyMaterialForm, isGemName, materialTypeForForm } from "@/lib/material-form";
import { findOre, type OreQualityPayload } from "@/lib/ore-quality-types";
import { OreQualityStatusBanner } from "@/components/quality-band";
import {
  PickedUpQualityInput,
  QualityInput,
} from "@/components/quality-input";

type MiningFormProps = {
  entry?: MiningEntry;
  onDone?: () => void;
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
};

type MaterialKind = "ore" | "gem";

const KIND_OPTIONS: { value: MaterialKind; label: string }[] = [
  { value: "ore", label: "Ore" },
  { value: "gem", label: "Gem" },
];

function kindFor(name: string, storedType?: string | null): MaterialKind {
  if (isGemName(name) || /\bgem/i.test(storedType ?? "")) return "gem";
  return "ore";
}

function toLocalInputValue(iso: string | undefined): string {
  if (!iso) {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60_000);
    return local.toISOString().slice(0, 16);
  }
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function MiningForm({
  entry,
  onDone,
  minables,
  oreQuality,
  locations,
}: MiningFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [materialName, setMaterialName] = useState(entry?.material_name ?? "");
  const [kind, setKind] = useState<MaterialKind>(
    entry
      ? kindFor(entry.material_name, entry.material_type)
      : "ore",
  );
  const [quality, setQuality] = useState(
    entry?.ore_quality != null ? String(entry.ore_quality) : "",
  );
  const [source, setSource] = useState<MiningSource>(entry?.source ?? "mined");
  const ore = useMemo(
    () => findOre(oreQuality.ores, materialName),
    [oreQuality.ores, materialName],
  );
  const [location, setLocation] = useState(entry?.location ?? "");
  const route = useMiningRoute();
  const prefill = !entry && route.tab === "add" ? route.arg : null;
  const prefillKey = prefill ? JSON.stringify([prefill, route.params]) : null;
  const [appliedPrefill, setAppliedPrefill] = useState<string | null>(null);
  if (prefillKey !== appliedPrefill && (prefillKey || appliedPrefill)) {
    setAppliedPrefill(prefillKey);
    if (prefill) {
      const match = minables.materials.find(
        (material) => material.name.toLowerCase() === prefill.toLowerCase(),
      );
      const name = match?.name ?? prefill;
      setMaterialName(name);
      setKind(kindFor(name));
      const { location: prefillLocation, source: prefillSource } = route.params;
      if (prefillLocation) setLocation(prefillLocation);
      if (MINING_SOURCES.some((option) => option.value === prefillSource)) {
        setSource(prefillSource as MiningSource);
        setQuality("");
      }
    }
  }

  function handleMaterialChange(name: string) {
    setMaterialName(name);
    setKind(kindFor(name));
  }

  function handleSourceChange(next: MiningSource) {
    if (next === source) return;
    setSource(next);
    const current = Number(quality);
    const keep =
      quality.trim() !== "" &&
      (next === "picked_up"
        ? isPickedUpQuality(current)
        : !isPickedUpQuality(current));
    if (!keep) setQuality("");
  }

  function handleSubmit(formData: FormData) {
    setError(null);
    setAdded(false);
    formData.set("source", source);
    if (
      source === "picked_up" &&
      (quality.trim() === "" || !isPickedUpQuality(Number(quality)))
    ) {
      setError("Choose the picked up quality: 0 or 500.");
      return;
    }
    formData.set("materialName", materialName);
    const form =
      minables.materials.find(
        (material) => material.name.toLowerCase() === materialName.trim().toLowerCase(),
      )?.form ?? classifyMaterialForm({ name: materialName });
    formData.set("materialType", materialTypeForForm(form, kind === "gem" ? "Gem" : "Ore"));
    formData.set("location", location);
    const minedAt = String(formData.get("minedAt") ?? "").trim();
    if (minedAt) {
      formData.set("minedAt", new Date(minedAt).toISOString());
    }
    startTransition(async () => {
      const result: ActionResult = entry
        ? await updateMiningEntryAction(entry.id, formData)
        : await addMiningEntryAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!entry) setAdded(true);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="entry-form">
      <MinablesStatusBanner payload={minables} />
      <OreQualityStatusBanner payload={oreQuality} />
      <div className="form-grid">
        <label className="field">
          <span>Material</span>
          <MaterialSelector
            value={materialName}
            onChange={handleMaterialChange}
            materials={minables.materials}
            required
            placeholder="Search Quantanium, Bexalite…"
          />
        </label>

        <div className="field">
          <span>Type</span>
          <div className="kind-toggle" role="radiogroup" aria-label="Material type">
            {KIND_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                className={kind === option.value ? "form-filter-btn active" : "form-filter-btn"}
                onClick={() => setKind(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field field-span">
          <span>Source</span>
          <div className="source-toggle" role="radiogroup" aria-label="Source">
            {MINING_SOURCES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={source === option.value}
                className={
                  source === option.value
                    ? "form-filter-btn active"
                    : "form-filter-btn"
                }
                onClick={() => handleSourceChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {source === "picked_up" ? (
          <PickedUpQualityInput value={quality} onChange={setQuality} />
        ) : (
          <QualityInput
            value={quality}
            onChange={setQuality}
            ore={ore}
            materialName={materialName}
            legacyPurity={
              entry && entry.ore_quality == null ? entry.quality : null
            }
          />
        )}

        <label className="field">
          <span>Quantity (SCU / units)</span>
          <input
            name="quantity"
            type="number"
            inputMode="decimal"
            step="any"
            min="0.001"
            required
            defaultValue={entry?.quantity ?? ""}
            placeholder="12.5"
          />
        </label>

        <label className="field">
          <span>Location</span>
          <LocationSelector
            value={location}
            onChange={setLocation}
            locations={locations}
            placeholder="Search Lyria, Port Tressler, Pyro…"
          />
        </label>

        <label className="field">
          <span>Session name</span>
          <input
            name="sessionName"
            defaultValue={entry?.session_name ?? ""}
            placeholder="Friday night run"
            autoComplete="off"
          />
        </label>

        <label className="field">
          <span>Date and time</span>
          <input
            name="minedAt"
            type="datetime-local"
            defaultValue={toLocalInputValue(entry?.mined_at)}
          />
        </label>

        <label className="field field-span">
          <span>Notes</span>
          <textarea
            name="notes"
            rows={3}
            defaultValue={entry?.notes ?? ""}
            placeholder="Ship, rock details, anything worth remembering…"
          />
        </label>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {added ? (
        <p className="form-success" role="status">
          Entry added. <a href="#entry-list">View entry list</a>
        </p>
      ) : null}

      <div className="form-actions">
        <button
          type="submit"
          className="btn-primary"
          disabled={pending || (source === "picked_up" && quality === "")}
          title={
            source === "picked_up" && quality === ""
              ? "Choose the picked up quality first: 0 or 500"
              : undefined
          }
        >
          {pending
            ? "Saving…"
            : entry
              ? "Save changes"
              : "Add entry"}
        </button>
        {entry && onDone ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={onDone}
            disabled={pending}
          >
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
