"use client";

import "./mining-runs.css";
import { useMiningRoute } from "@/lib/mining-route";
import { useRouter } from "@/lib/use-router";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import {
  addMiningRunAction,
  updateMiningRunAction,
  type ActionResult,
} from "@/app/actions";
import {
  MaterialSelector,
  MinablesStatusBanner,
} from "@/components/material-selector";
import { LocationSelector } from "@/components/location-selector";
import type { LocationOption } from "@/lib/location-types";
import type { MinableMaterial, MinablesPayload } from "@/lib/minable-types";
import {
  type MiningLotInput,
  type MiningRun,
  type MiningSource,
} from "@/lib/mining-types";
import {
  baseMaterialName,
  classifyMaterialForm,
  formLabel,
  groupByMaterial,
  isGemName,
  materialTypeForForm,
  type MaterialForm,
  type MaterialGroup,
} from "@/lib/material-form";
import { findOre, type OreQualityPayload } from "@/lib/ore-quality-types";
import { OreQualityStatusBanner } from "@/components/quality-band";
import { LotPickedUpQuality, LotQualityInput } from "@/components/quality-input";

type MiningFormProps = {
  /** Entry to edit; omitted to add a new one. */
  run?: MiningRun;
  /** Source of a new entry: mining runs are "mined"; the Storage page adds "picked_up" stock. */
  source?: MiningSource;
  /** Material to start the first block with. */
  initialMaterial?: string | null;
  onDone?: () => void;
  minables: MinablesPayload;
  oreQuality: OreQualityPayload;
  locations: LocationOption[];
};

type Kind = "ore" | "gem";

type LotDraft = {
  key: string;
  /** Saved lot being edited. */
  id?: string;
  origName?: string;
  form: MaterialForm;
  quality: string;
  quantity: string;
};

type MaterialDraft = {
  key: string;
  /** Material without its state suffix: "Agricium" for "Agricium (Ore)". */
  material: string;
  kind: Kind;
  lots: LotDraft[];
};

const FORMS: MaterialForm[] = ["raw", "refined"];

let keySeed = 0;
const nextKey = () => `d${++keySeed}`;

function kindFor(name: string, storedType?: string | null): Kind {
  if (isGemName(name) || /\bgem/i.test(storedType ?? "")) return "gem";
  return "ore";
}

function toLocalInputValue(iso: string | undefined): string {
  const date = iso ? new Date(iso) : new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function emptyLot(form: MaterialForm = "refined"): LotDraft {
  return { key: nextKey(), form, quality: "", quantity: "" };
}

function emptyMaterial(name = "", form: MaterialForm = "refined"): MaterialDraft {
  return {
    key: nextKey(),
    material: name,
    kind: kindFor(name),
    lots: [emptyLot(form)],
  };
}

function draftsFromRun(
  run: MiningRun,
  known: (base: string) => boolean,
): MaterialDraft[] {
  const byMaterial = new Map<string, MaterialDraft>();
  for (const lot of run.lots) {
    const base = baseMaterialName(lot.material_name);
    const material = known(base) ? base : lot.material_name;
    const key = material.toLowerCase();
    const draft = byMaterial.get(key) ?? {
      key: nextKey(),
      material,
      kind: kindFor(lot.material_name, lot.material_type),
      lots: [],
    };
    draft.lots.push({
      key: nextKey(),
      id: lot.id,
      origName: lot.material_name,
      form: classifyMaterialForm({
        name: lot.material_name,
        materialType: lot.material_type,
      }),
      quality: lot.ore_quality != null ? String(lot.ore_quality) : "",
      quantity: String(lot.quantity),
    });
    byMaterial.set(key, draft);
  }
  return [...byMaterial.values()];
}

function prefilledMaterial(
  name: string | null | undefined,
  groups: Map<string, MaterialGroup<MinableMaterial>>,
): MaterialDraft {
  if (!name) return emptyMaterial();
  const base = baseMaterialName(name);
  const material = groups.has(base.toLowerCase()) ? base : name;
  return { ...emptyMaterial(material, classifyMaterialForm({ name })), kind: kindFor(name) };
}

export function MiningForm({
  run,
  source: newSource = "mined",
  initialMaterial,
  onDone,
  minables,
  oreQuality,
  locations,
}: MiningFormProps) {
  const router = useRouter();
  const route = useMiningRoute();
  const groups = useMemo(() => {
    const map = new Map<string, MaterialGroup<MinableMaterial>>();
    for (const group of groupByMaterial(
      minables.materials,
      (material) => material.name,
      (material) => (material.form === "raw" ? "raw" : "refined"),
    )) {
      map.set(group.key, group);
    }
    return map;
  }, [minables.materials]);

  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const source: MiningSource = run?.source ?? newSource;
  const [location, setLocation] = useState(run?.location ?? "");
  const [sessionName, setSessionName] = useState(run?.session_name ?? "");
  const [notes, setNotes] = useState(run?.notes ?? "");
  const [minedAt, setMinedAt] = useState(() => toLocalInputValue(run?.mined_at));
  const [materials, setMaterials] = useState<MaterialDraft[]>(() =>
    run
      ? draftsFromRun(run, (base) => groups.has(base.toLowerCase()))
      : [prefilledMaterial(initialMaterial, groups)],
  );

  function formsFor(material: string): MaterialForm[] {
    const group = groups.get(baseMaterialName(material).toLowerCase());
    if (!group) return [classifyMaterialForm({ name: material })];
    return FORMS.filter((form) => group[form] != null);
  }

  function nameFor(draft: MaterialDraft, lot: LotDraft): string {
    const base = baseMaterialName(draft.material);
    const group = groups.get(base.toLowerCase());
    const type = materialTypeForForm(lot.form, draft.kind === "gem" ? "Gem" : "Ore");
    if (
      lot.origName &&
      baseMaterialName(lot.origName).toLowerCase() === base.toLowerCase() &&
      classifyMaterialForm({ name: lot.origName, materialType: type }) === lot.form
    ) {
      return lot.origName;
    }
    if (!group) return draft.material.trim();
    return (group[lot.form] ?? group.refined ?? group.raw)?.name ?? draft.material.trim();
  }

  function updateMaterial(key: string, patch: (draft: MaterialDraft) => MaterialDraft) {
    setMaterials((current) =>
      current.map((draft) => (draft.key === key ? patch(draft) : draft)),
    );
  }

  function updateLot(
    materialKey: string,
    lotKey: string,
    patch: Partial<LotDraft>,
  ) {
    updateMaterial(materialKey, (draft) => ({
      ...draft,
      lots: draft.lots.map((lot) =>
        lot.key === lotKey ? { ...lot, ...patch } : lot,
      ),
    }));
  }

  function chooseMaterial(key: string, name: string, picked?: MinableMaterial) {
    const base = baseMaterialName(name);
    const material = groups.has(base.toLowerCase()) ? base : name.trim();
    const form: MaterialForm = picked
      ? picked.form === "raw"
        ? "raw"
        : "refined"
      : classifyMaterialForm({ name });
    const available = formsFor(material);
    const fit = (wanted: MaterialForm): MaterialForm =>
      available.includes(wanted) ? wanted : (available[0] ?? "refined");
    updateMaterial(key, (draft) => {
      const changed = draft.material.toLowerCase() !== material.toLowerCase();
      return {
        ...draft,
        material,
        kind: changed && (picked || groups.has(base.toLowerCase())) ? kindFor(name) : draft.kind,
        lots: changed
          ? draft.lots.map((lot) => ({ ...lot, origName: undefined, form: fit(form) }))
          : draft.lots,
      };
    });
  }

  const prefill = !run && route.tab === "add" ? route.arg : null;
  const prefillKey = prefill ? JSON.stringify([prefill, route.params]) : null;
  const [appliedPrefill, setAppliedPrefill] = useState<string | null>(null);
  if (prefillKey !== appliedPrefill && (prefillKey || appliedPrefill)) {
    setAppliedPrefill(prefillKey);
    if (prefill) {
      const match = minables.materials.find(
        (material) => material.name.toLowerCase() === prefill.toLowerCase(),
      );
      const name = match?.name ?? prefill;
      const baseName = baseMaterialName(name);
      const base = groups.has(baseName.toLowerCase()) ? baseName : name;
      const form: MaterialForm = match?.form === "raw" ? "raw" : classifyMaterialForm({ name });
      setMaterials((current) => {
        const same = current.find(
          (draft) => draft.material.toLowerCase() === base.toLowerCase(),
        );
        if (same) return current;
        const blank = current.find((draft) => draft.material.trim() === "");
        if (!blank) {
          return [...current, { ...emptyMaterial(base, form), kind: kindFor(name) }];
        }
        return current.map((draft) =>
          draft === blank
            ? {
                ...draft,
                material: base,
                kind: kindFor(name),
                lots: draft.lots.map((lot) => ({ ...lot, form })),
              }
            : draft,
        );
      });
      const { location: prefillLocation } = route.params;
      if (prefillLocation) setLocation(prefillLocation);
    }
  }

  const lotCount = materials.reduce((sum, draft) => sum + draft.lots.length, 0);
  const totalQuantity = materials.reduce(
    (sum, draft) =>
      sum +
      draft.lots.reduce((inner, lot) => inner + (Number(lot.quantity) || 0), 0),
    0,
  );

  function buildLots(): MiningLotInput[] | string {
    const lots: MiningLotInput[] = [];
    for (const draft of materials) {
      const label = draft.material.trim();
      if (!label) return "Choose a material for every block, or remove the empty one.";
      for (const lot of draft.lots) {
        const quantity = Number(lot.quantity);
        if (lot.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0) {
          return `Enter a quantity above zero for ${label}.`;
        }
        if (lot.quality.trim() === "") {
          return source === "picked_up"
            ? `Choose the picked up quality for ${label}: 0 or 500.`
            : `Enter a quality (0–1000) for ${label}.`;
        }
        lots.push({
          id: lot.id,
          materialName: nameFor(draft, lot),
          materialType: materialTypeForForm(lot.form, draft.kind === "gem" ? "Gem" : "Ore"),
          quantity,
          oreQuality: Number(lot.quality),
        });
      }
    }
    return lots;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setAdded(null);
    const lots = buildLots();
    if (typeof lots === "string") {
      setError(lots);
      return;
    }
    const input = {
      source,
      location,
      sessionName,
      notes,
      minedAt: minedAt ? new Date(minedAt).toISOString() : undefined,
      lots,
    };
    startTransition(async () => {
      const result: ActionResult = run
        ? await updateMiningRunAction(run.id, input)
        : await addMiningRunAction(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!run) {
        setAdded(lots.length);
        setMaterials((current) =>
          current.map((draft) => ({
            ...draft,
            lots: [emptyLot(draft.lots[draft.lots.length - 1]?.form ?? "refined")],
          })),
        );
        setMinedAt(toLocalInputValue(undefined));
        setSessionName("");
        setNotes("");
      }
      onDone?.();
      router.refresh();
    });
  }

  const pickedUp = source === "picked_up";
  const missingPickedUpQuality =
    pickedUp && materials.some((draft) => draft.lots.some((lot) => lot.quality === ""));

  return (
    <form onSubmit={handleSubmit} className="entry-form run-form">
      <MinablesStatusBanner payload={minables} />
      <OreQualityStatusBanner payload={oreQuality} />

      <div className="form-grid">
        <label className="field">
          <span>Stored at</span>
          <LocationSelector
            value={location}
            onChange={setLocation}
            locations={locations}
            placeholder="Where is it stored? Search Lyria, Port Tressler…"
          />
        </label>

        {pickedUp ? null : (
        <label className="field">
          <span>Session name</span>
          <input
            name="sessionName"
            value={sessionName}
            onChange={(event) => setSessionName(event.target.value)}
            placeholder="Friday night run"
            autoComplete="off"
          />
        </label>
        )}

        <label className="field">
          <span>Date and time</span>
          <input
            name="minedAt"
            type="datetime-local"
            value={minedAt}
            onChange={(event) => setMinedAt(event.target.value)}
          />
        </label>
      </div>

      <section className="run-materials" aria-label="Materials in this entry">
        <div className="run-materials-head">
          <h3>Materials</h3>
          <span className="run-summary" data-testid="run-summary">
            {materials.length} {materials.length === 1 ? "material" : "materials"} ·{" "}
            {lotCount} {lotCount === 1 ? "lot" : "lots"} ·{" "}
            {Math.round(totalQuantity * 100) / 100} SCU
          </span>
        </div>

        {materials.map((draft, index) => {
          const forms = formsFor(draft.material);
          const ore = findOre(oreQuality.ores, draft.material);
          const label = draft.material.trim() || `material ${index + 1}`;
          return (
            <div key={draft.key} className="run-material" data-testid="run-material">
              <div className="run-material-head">
                <div className="run-material-pick">
                  <MaterialSelector
                    value={draft.material}
                    onChange={(name, picked) => chooseMaterial(draft.key, name, picked)}
                    materials={minables.materials}
                    placeholder="Search Quantainium, Bexalite…"
                    kind={draft.kind}
                    onKindChange={(next) =>
                      updateMaterial(draft.key, (current) => ({ ...current, kind: next }))
                    }
                  />
                </div>
                {materials.length > 1 ? (
                  <button
                    type="button"
                    className="btn-ghost run-remove"
                    aria-label={`Remove ${label}`}
                    onClick={() =>
                      setMaterials((current) =>
                        current.filter((item) => item.key !== draft.key),
                      )
                    }
                  >
                    Remove
                  </button>
                ) : null}
              </div>

              <ul className="run-lots" aria-label={`Quality lots for ${label}`}>
                {draft.lots.map((lot) => (
                  <li key={lot.key} className="run-lot" data-testid="run-lot">
                    <div
                      className="lot-state"
                      role="radiogroup"
                      aria-label={`State of lot for ${label}`}
                    >
                      {FORMS.map((form) => (
                        <button
                          key={form}
                          type="button"
                          role="radio"
                          aria-checked={lot.form === form}
                          disabled={!forms.includes(form)}
                          title={
                            forms.includes(form)
                              ? undefined
                              : `${label} has no ${formLabel(form).toLowerCase()} form`
                          }
                          className={
                            lot.form === form
                              ? `form-filter-btn active lot-state-${form}`
                              : `form-filter-btn lot-state-${form}`
                          }
                          onClick={() =>
                            updateLot(draft.key, lot.key, { form })
                          }
                        >
                          {formLabel(form)}
                        </button>
                      ))}
                    </div>
                    {pickedUp ? (
                      <LotPickedUpQuality
                        value={lot.quality}
                        onChange={(quality) => updateLot(draft.key, lot.key, { quality })}
                        label={label}
                      />
                    ) : (
                      <LotQualityInput
                        value={lot.quality}
                        onChange={(quality) => updateLot(draft.key, lot.key, { quality })}
                        ore={ore}
                        label={label}
                      />
                    )}
                    <label className="lot-qty">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.001"
                        value={lot.quantity}
                        onChange={(event) =>
                          updateLot(draft.key, lot.key, { quantity: event.target.value })
                        }
                        placeholder="12.5"
                        aria-label={`Quantity in SCU for ${label}`}
                        data-testid="lot-quantity"
                      />
                      <span className="lot-unit">SCU</span>
                    </label>
                    {draft.lots.length > 1 ? (
                      <button
                        type="button"
                        className="btn-ghost lot-remove"
                        aria-label={`Remove lot of ${label}`}
                        title="Remove this lot"
                        onClick={() =>
                          updateMaterial(draft.key, (current) => ({
                            ...current,
                            lots: current.lots.filter((item) => item.key !== lot.key),
                          }))
                        }
                      >
                        ×
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn-ghost run-add"
                onClick={() =>
                  updateMaterial(draft.key, (current) => ({
                    ...current,
                    lots: [
                      ...current.lots,
                      emptyLot(current.lots[current.lots.length - 1]?.form ?? "refined"),
                    ],
                  }))
                }
              >
                + Add quality
              </button>
            </div>
          );
        })}

        <button
          type="button"
          className="btn-secondary run-add-material"
          onClick={() => setMaterials((current) => [...current, emptyMaterial()])}
        >
          + Add material
        </button>
      </section>

      <label className="field field-span">
        <span>Notes</span>
        <textarea
          name="notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Ship, rock details, anything worth remembering…"
        />
      </label>

      {error ? <p className="form-error">{error}</p> : null}
      {added != null ? (
        <p className="form-success" role="status">
          {pickedUp ? "Picked up stock added" : "Entry added"} ({added}{" "}
          {added === 1 ? "lot" : "lots"}).
          {pickedUp ? null : (
            <>
              {" "}
              <a href="#entry-list">View entry list</a>
            </>
          )}
        </p>
      ) : null}

      <div className="form-actions">
        <button
          type="submit"
          className="btn-primary"
          disabled={pending || missingPickedUpQuality}
          title={
            missingPickedUpQuality
              ? "Choose 0 or 500 for every picked up lot"
              : undefined
          }
        >
          {pending ? "Saving…" : run ? "Save changes" : pickedUp ? "Add picked up" : "Add entry"}
        </button>
        {run && onDone ? (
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
