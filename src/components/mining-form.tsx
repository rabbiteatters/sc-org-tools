"use client";

import "./mining-runs.css";
import { useMiningRoute } from "@/lib/mining-route";
import { useRouter } from "@/lib/use-router";
import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import {
  addMiningRunAction,
  updateMiningRunAction,
  type ActionResult,
} from "@/app/actions";
import {
  MaterialSelector,
} from "@/components/material-selector";
import { FormErrorDialog } from "@/components/form-error-dialog";
import { LocationSelector } from "@/components/location-selector";
import type { LocationOption } from "@/lib/location-types";
import type { MinableMaterial, MinablesPayload } from "@/lib/minable-types";
import {
  PICKED_UP_QUALITIES,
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
import { QUALITY_MAX, findOre, type OreQualityPayload } from "@/lib/ore-quality-types";
import { LotPickedUpQuality, LotQualityInput } from "@/components/quality-input";
import { VisibilityFields } from "@/components/visibility-fields";
import type { AccountOrg } from "@/lib/auth/account-types";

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
  /** Orgs the signed-in user can share entries with. */
  orgs?: AccountOrg[];
  selectedOrgSid?: string | null;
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
  orgs = [],
  selectedOrgSid = null,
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
  const [showErrors, setShowErrors] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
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
  const [entryForm, setEntryForm] = useState<MaterialForm | null>(() => {
    const forms = new Set(
      materials.flatMap((draft) => draft.lots.map((lot) => lot.form)),
    );
    return forms.size === 1 ? [...forms][0] : forms.size === 0 ? "refined" : null;
  });

  function formsFor(material: string): MaterialForm[] {
    const group = groups.get(baseMaterialName(material).toLowerCase());
    if (!group) return FORMS;
    return FORMS.filter((form) => group[form] != null);
  }

  function fitForm(material: string, wanted: MaterialForm): MaterialForm {
    if (!material.trim()) return wanted;
    const available = formsFor(material);
    return available.includes(wanted) ? wanted : (available[0] ?? wanted);
  }

  function chooseEntryForm(form: MaterialForm) {
    setEntryForm(form);
    setMaterials((current) =>
      current.map((draft) => ({
        ...draft,
        lots: draft.lots.map((lot) => ({ ...lot, form: fitForm(draft.material, form) })),
      })),
    );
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
    const available = formsFor(material);
    const pickedForm: MaterialForm = picked
      ? picked.form === "raw"
        ? "raw"
        : "refined"
      : classifyMaterialForm({ name });
    // Picking the other state's chip on an option switches the whole entry.
    const switchesEntry =
      picked != null &&
      entryForm != null &&
      pickedForm !== entryForm &&
      available.includes(entryForm) &&
      available.includes(pickedForm);
    const current = materials.find((draft) => draft.key === key)?.lots[0]?.form;
    const target: MaterialForm = switchesEntry
      ? pickedForm
      : (entryForm ?? (picked ? current : undefined) ?? pickedForm);
    const fit = (material: string) => fitForm(material, target);
    if (switchesEntry) setEntryForm(target);
    setMaterials((current) =>
      current.map((draft) => {
        if (draft.key !== key) {
          return switchesEntry
            ? { ...draft, lots: draft.lots.map((lot) => ({ ...lot, form: fit(draft.material) })) }
            : draft;
        }
        const changed = draft.material.toLowerCase() !== material.toLowerCase();
        return {
          ...draft,
          material,
          kind: changed && (picked || groups.has(base.toLowerCase())) ? kindFor(name) : draft.kind,
          lots:
            changed || switchesEntry
              ? draft.lots.map((lot) => ({ ...lot, origName: undefined, form: fit(material) }))
              : draft.lots,
        };
      }),
    );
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
      const matchedForm: MaterialForm =
        match?.form === "raw" ? "raw" : classifyMaterialForm({ name });
      const form = fitForm(base, entryForm ?? matchedForm);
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

  const issues = (() => {
    const found = {
      messages: [] as string[],
      materials: new Set<string>(),
      qualities: new Set<string>(),
      quantities: new Set<string>(),
    };
    materials.forEach((draft, index) => {
      const label = draft.material.trim();
      if (!label) {
        found.materials.add(draft.key);
        found.messages.push(`Choose a material for block ${index + 1}, or remove the empty one.`);
      }
      const name = label || `material ${index + 1}`;
      if (label && entryForm) {
        const available = formsFor(label);
        if (!available.includes(entryForm)) {
          found.materials.add(draft.key);
          found.messages.push(
            `${label} can only be ${formLabel(available[0] ?? entryForm).toLowerCase()}, but ${formLabel(entryForm).toLowerCase()} is selected. Switch the state or choose another material.`,
          );
        }
      }
      for (const lot of draft.lots) {
        const quantity = Number(lot.quantity);
        if (lot.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0) {
          found.quantities.add(lot.key);
          found.messages.push(`Enter a quantity above zero for ${name}.`);
        }
        const quality = Number(lot.quality);
        if (lot.quality.trim() === "" || !Number.isFinite(quality)) {
          found.qualities.add(lot.key);
          found.messages.push(
            source === "picked_up"
              ? `Choose the picked up quality for ${name}: 0 or 500.`
              : `Enter a quality (0–1000) for ${name}.`,
          );
        } else if (
          source === "picked_up"
            ? !PICKED_UP_QUALITIES.some((allowed) => allowed === quality)
            : quality < 0 || quality > QUALITY_MAX
        ) {
          found.qualities.add(lot.key);
          found.messages.push(
            source === "picked_up"
              ? `Picked up quality for ${name} must be 0 or 500.`
              : `Quality for ${name} must be between 0 and ${QUALITY_MAX}.`,
          );
        }
      }
    });
    found.messages = [...new Set(found.messages)];
    return found;
  })();

  function buildLots(): MiningLotInput[] {
    const lots: MiningLotInput[] = [];
    for (const draft of materials) {
      for (const lot of draft.lots) {
        lots.push({
          id: lot.id,
          materialName: nameFor(draft, lot),
          materialType: materialTypeForForm(lot.form, draft.kind === "gem" ? "Gem" : "Ore"),
          quantity: Number(lot.quantity),
          oreQuality: Number(lot.quality),
        });
      }
    }
    return lots;
  }

  const showIssues = (set: Set<string>, key: string) => showErrors && set.has(key);

  function closeErrorDialog() {
    setDialogOpen(false);
    window.setTimeout(() => {
      const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (!target) return;
      target.scrollIntoView({ block: "center", behavior: "smooth" });
      const focusable = target.matches("input, button, select, textarea")
        ? target
        : target.querySelector<HTMLElement>("input, button");
      focusable?.focus({ preventScroll: true });
    }, 0);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setAdded(null);
    if (issues.messages.length > 0) {
      setShowErrors(true);
      setDialogOpen(true);
      return;
    }
    const lots = buildLots();
    const form = formRef.current;
    const visibility =
      form?.querySelector<HTMLInputElement>('input[name="visibility"]:checked')?.value ===
      "shared"
        ? ("shared" as const)
        : ("private" as const);
    const sharedOrgSids = form
      ? [...form.querySelectorAll<HTMLInputElement>('input[name="sharedOrgSids"]:checked')].map(
          (input) => input.value,
        )
      : [];
    const input = {
      source,
      location,
      sessionName,
      notes,
      minedAt: minedAt ? new Date(minedAt).toISOString() : undefined,
      lots,
      visibility,
      sharedOrgSids,
    };
    startTransition(async () => {
      const result: ActionResult = run
        ? await updateMiningRunAction(run.id, input)
        : await addMiningRunAction(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setShowErrors(false);
      if (!run) {
        setAdded(lots.length);
        setMaterials((current) =>
          current.map((draft) => ({
            ...draft,
            lots: [emptyLot(entryForm ?? draft.lots[draft.lots.length - 1]?.form ?? "raw")],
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

  return (
    <form onSubmit={handleSubmit} className="entry-form run-form" ref={formRef} noValidate>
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
          <div
            className="lot-state entry-state"
            role="radiogroup"
            aria-label="State of every material in this entry"
            data-testid="entry-state"
          >
            {FORMS.map((form) => (
              <button
                key={form}
                type="button"
                role="radio"
                aria-checked={entryForm === form}
                className={
                  entryForm === form
                    ? `form-filter-btn active lot-state-${form}`
                    : `form-filter-btn lot-state-${form}`
                }
                onClick={() => chooseEntryForm(form)}
              >
                {formLabel(form)}
              </button>
            ))}
          </div>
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
                    displayValue={
                      draft.lots[0] ? nameFor(draft, draft.lots[0]) : draft.material
                    }
                    onChange={(name, picked) => chooseMaterial(draft.key, name, picked)}
                    materials={minables.materials}
                    placeholder="Search Quantainium, Bexalite…"
                    invalid={showIssues(issues.materials, draft.key)}
                    kind={draft.kind}
                    preferredForm={entryForm ?? draft.lots[0]?.form}
                    onKindChange={(next) =>
                      updateMaterial(draft.key, (current) => ({ ...current, kind: next }))
                    }
                  />
                </div>
                {entryForm && draft.material.trim() && !forms.includes(entryForm) ? (
                  <span
                    className={`run-state-note${showIssues(issues.materials, draft.key) ? " is-invalid" : ""}`}
                  >
                    {formLabel(forms[0] ?? entryForm)} only
                  </span>
                ) : null}
                <button
                  type="button"
                  className="btn-ghost run-remove"
                  aria-label={`Remove ${label}`}
                  disabled={materials.length <= 1}
                  onClick={() =>
                    setMaterials((current) =>
                      current.filter((item) => item.key !== draft.key),
                    )
                  }
                >
                  Remove
                </button>
              </div>

              <ul className="run-lots" aria-label={`Quality lots for ${label}`}>
                {draft.lots.map((lot) => (
                  <li key={lot.key} className="run-lot" data-testid="run-lot">
                    {pickedUp ? (
                      <LotPickedUpQuality
                        invalid={showIssues(issues.qualities, lot.key)}
                        value={lot.quality}
                        onChange={(quality) => updateLot(draft.key, lot.key, { quality })}
                        label={label}
                      />
                    ) : (
                      <LotQualityInput
                        invalid={showIssues(issues.qualities, lot.key)}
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
                        aria-invalid={showIssues(issues.quantities, lot.key) || undefined}
                        data-testid="lot-quantity"
                      />
                      <span className="lot-unit">SCU</span>
                    </label>
                    <button
                      type="button"
                      className="btn-ghost lot-remove"
                      aria-label={`Remove lot of ${label}`}
                      disabled={draft.lots.length <= 1}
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
                      emptyLot(
                        entryForm ?? current.lots[current.lots.length - 1]?.form ?? "raw",
                      ),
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
          onClick={() =>
            setMaterials((current) => [...current, emptyMaterial("", entryForm ?? "raw")])
          }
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

      <VisibilityFields
        orgs={orgs}
        selectedOrgSid={selectedOrgSid}
        defaultVisibility={selectedOrgSid ? "shared" : "private"}
        defaultSharedOrgSids={selectedOrgSid ? [selectedOrgSid] : []}
      />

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
          disabled={pending}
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
      {dialogOpen ? (
        <FormErrorDialog messages={issues.messages} onClose={closeErrorDialog} />
      ) : null}
    </form>
  );
}
