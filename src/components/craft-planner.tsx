"use client";

import { useRouter } from "@/lib/use-router";
import { useEffect, useMemo, useState, useTransition } from "react";
import { completeCraftAction } from "@/app/craft-actions";
import { RecipeSelector } from "@/components/recipe-selector";
import type {
  Blueprint,
  BlueprintMaterial,
  MaterialNeed,
} from "@/lib/blueprint-types";
import type { CraftCatalogPayload } from "@/lib/craft-catalog-types";
import { MaterialBadges } from "@/components/form-split";
import type { AccountOrg } from "@/lib/auth/account-types";

type CraftPlannerProps = {
  catalog: CraftCatalogPayload;
  availableByMaterial: Record<string, number>;
  orgs?: AccountOrg[];
  selectedOrgSid?: string | null;
};

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function CraftPlanner({
  catalog,
  availableByMaterial,
  orgs = [],
  selectedOrgSid = null,
}: CraftPlannerProps) {
  const router = useRouter();
  const blueprints = catalog.recipes;
  const [blueprintId, setBlueprintId] = useState(blueprints[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [visibility, setVisibility] = useState<"private" | "shared">(
    selectedOrgSid ? "shared" : "private",
  );
  const [sharedOrgSids, setSharedOrgSids] = useState<string[]>(
    selectedOrgSid ? [selectedOrgSid] : [],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!blueprints.some((recipe) => recipe.id === blueprintId)) {
      setBlueprintId(blueprints[0]?.id ?? "");
    }
  }, [blueprints, blueprintId]);

  const selected = useMemo(
    () => blueprints.find((b) => b.id === blueprintId) ?? null,
    [blueprints, blueprintId],
  );

  const materials: MaterialNeed[] = useMemo(() => {
    if (!selected) return [];
    const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
    return selected.materials.map((mat: BlueprintMaterial) => {
      const needed = mat.quantity_per_craft * qty;
      const available =
        availableByMaterial[mat.material_name.toLowerCase()] ?? 0;
      return {
        material_name: mat.material_name,
        needed,
        available,
        missing: Math.max(0, needed - available),
      };
    });
  }, [selected, quantity, availableByMaterial]);

  const canCraft =
    !!selected &&
    quantity > 0 &&
    materials.length > 0 &&
    materials.every((m) => m.missing === 0);

  function handleComplete() {
    if (!selected) return;
    setError(null);
    const formData = new FormData();
    formData.set("blueprintId", selected.id);
    formData.set("quantity", String(quantity));
    formData.set("notes", notes);
    formData.set("visibility", visibility);
    for (const sid of sharedOrgSids) formData.append("sharedOrgSids", sid);
    startTransition(async () => {
      const result = await completeCraftAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotes("");
      router.refresh();
    });
  }

  if (blueprints.length === 0) {
    return (
      <p className="empty-state">
        No recipes available from the Wiki or local catalog yet.
      </p>
    );
  }

  return (
    <div className="craft-planner">
      <p className={`catalog-status catalog-status-${catalog.source}`} role="status">
        Recipes: Star Citizen Wiki · {catalog.source} · {catalog.counts.wikelo}{" "}
        Wikelo · {catalog.counts.blueprints} blueprints ·{" "}
        {catalog.counts.local} local
        {catalog.fetchedAt
          ? ` · fetched ${new Date(catalog.fetchedAt).toLocaleString()}`
          : ""}
        . {catalog.statusMessage}
      </p>

      <div className="form-grid">
        <label className="field field-span">
          <span>Blueprint / Wikelo mission</span>
          <RecipeSelector
            recipes={blueprints}
            value={blueprintId}
            onChange={setBlueprintId}
          />
        </label>

        <label className="field">
          <span>Quantity to craft / complete</span>
          <input
            type="number"
            min={1}
            step={1}
            value={quantity}
            onChange={(event) => setQuantity(Number(event.target.value))}
          />
        </label>

        <label className="field">
          <span>Notes</span>
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional craft notes"
          />
        </label>
      </div>

      {selected?.description ? (
        <p className="help-text">
          {selected.description}
        </p>
      ) : null}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Material</th>
              <th>Needed</th>
              <th>Available</th>
              <th>Missing</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((row) => {
              return (
                <tr key={row.material_name}>
                  <td>
                    {row.material_name}
                    <MaterialBadges name={row.material_name} />
                  </td>
                  <td>{formatQty(row.needed)}</td>
                  <td>{formatQty(row.available)}</td>
                  <td className={row.missing > 0 ? "missing" : "ok"}>
                    {formatQty(row.missing)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <fieldset className="visibility-fields" data-testid="visibility-fields">
        <legend>Visibility</legend>
        <label className="visibility-option">
          <input
            type="radio"
            checked={visibility === "private"}
            onChange={() => {
              setVisibility("private");
              setSharedOrgSids([]);
            }}
          />
          <span>
            <strong>Private</strong>
            <span className="form-hint">Only you can see this craft.</span>
          </span>
        </label>
        <label className="visibility-option">
          <input
            type="radio"
            checked={visibility === "shared"}
            disabled={!selectedOrgSid && orgs.length === 0}
            onChange={() => {
              setVisibility("shared");
              setSharedOrgSids(
                selectedOrgSid
                  ? [selectedOrgSid]
                  : orgs[0]
                    ? [orgs[0].sid]
                    : [],
              );
            }}
          />
          <span>
            <strong>Shared with org(s)</strong>
            <span className="form-hint">
              {selectedOrgSid || orgs[0]?.sid
                ? `Shared to ${selectedOrgSid ?? orgs[0]?.sid}.`
                : "Select an organisation on Account first."}
            </span>
          </span>
        </label>
      </fieldset>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="form-actions">
        <button
          type="button"
          className="btn-primary"
          disabled={!canCraft || pending}
          onClick={handleComplete}
        >
          {pending ? "Recording…" : "Mark crafted / complete"}
        </button>
        {!canCraft && selected ? (
          <p className="inline-hint">
            Mine or adjust inventory until missing materials hit zero.
          </p>
        ) : null}
      </div>
    </div>
  );
}
