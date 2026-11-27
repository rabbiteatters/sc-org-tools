"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { completeCraftAction } from "@/app/craft-actions";
import type {
  Blueprint,
  BlueprintMaterial,
  MaterialNeed,
} from "@/lib/blueprint-types";

type CraftPlannerProps = {
  blueprints: Blueprint[];
  availableByMaterial: Record<string, number>;
};

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function CraftPlanner({
  blueprints,
  availableByMaterial,
}: CraftPlannerProps) {
  const router = useRouter();
  const [blueprintId, setBlueprintId] = useState(blueprints[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
        No blueprints yet. Add one below to start planning crafts.
      </p>
    );
  }

  return (
    <div className="craft-planner">
      <div className="form-grid">
        <label className="field field-span">
          <span>Blueprint / Wikelo mission</span>
          <select
            value={blueprintId}
            onChange={(event) => setBlueprintId(event.target.value)}
          >
            {blueprints.map((blueprint) => (
              <option key={blueprint.id} value={blueprint.id}>
                {blueprint.kind === "wikelo" ? "Wikelo" : "Blueprint"} —{" "}
                {blueprint.name}
              </option>
            ))}
          </select>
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
        <p className="panel-lead" style={{ marginTop: "1rem" }}>
          {selected.description}
        </p>
      ) : null}

      <div className="needs-table-wrap">
        <table className="needs-table">
          <thead>
            <tr>
              <th>Material</th>
              <th>Needed</th>
              <th>Available</th>
              <th>Missing</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((row) => (
              <tr key={row.material_name}>
                <td>{row.material_name}</td>
                <td>{formatQty(row.needed)}</td>
                <td>{formatQty(row.available)}</td>
                <td className={row.missing > 0 ? "missing" : "ok"}>
                  {formatQty(row.missing)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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
