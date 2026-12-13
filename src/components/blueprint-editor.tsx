"use client";

import { useRouter } from "@/lib/use-router";
import { useState, useTransition } from "react";
import {
  createBlueprintAction,
  deleteBlueprintAction,
} from "@/app/craft-actions";
import { MaterialSelector } from "@/components/material-selector";
import type { Blueprint } from "@/lib/blueprint-types";
import type { MinableMaterial } from "@/lib/minable-types";

type Row = { materialName: string; quantityPerCraft: string };

export function BlueprintEditor({
  blueprints,
  materials,
}: {
  blueprints: Blueprint[];
  materials: MinableMaterial[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([
    { materialName: "", quantityPerCraft: "1" },
    { materialName: "", quantityPerCraft: "1" },
  ]);

  function handleCreate(formData: FormData) {
    setError(null);
    for (const row of rows) {
      formData.append("materialName", row.materialName);
      formData.append("materialQty", row.quantityPerCraft);
    }
    startTransition(async () => {
      const result = await createBlueprintAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRows([
        { materialName: "", quantityPerCraft: "1" },
        { materialName: "", quantityPerCraft: "1" },
      ]);
      router.refresh();
    });
  }

  function handleDelete(id: string, name: string) {
    if (!window.confirm(`Delete “${name}”?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteBlueprintAction(id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  const localOnly = blueprints.filter((blueprint) => !blueprint.id.startsWith("scw-"));

  return (
    <div className="blueprint-editor">
      <form action={handleCreate} className="entry-form">
        <div className="form-grid">
          <label className="field">
            <span>Name</span>
            <input name="name" required placeholder="Custom Wikelo path" />
          </label>
          <label className="field">
            <span>Kind</span>
            <select name="kind" defaultValue="blueprint">
              <option value="blueprint">Blueprint</option>
              <option value="wikelo">Wikelo mission</option>
            </select>
          </label>
          <label className="field field-span">
            <span>Description</span>
            <input
              name="description"
              placeholder="Optional notes — recipes change by patch"
            />
          </label>
        </div>

        <div className="material-rows">
          <p className="field">
            <span>Materials per craft</span>
          </p>
          {rows.map((row, index) => (
            <div className="material-row" key={`row-${index}`}>
              <MaterialSelector
                name={`editor-material-${index}`}
                value={row.materialName}
                materials={materials}
                required={index === 0}
                placeholder="Search material"
                onChange={(materialName) => {
                  const next = [...rows];
                  next[index] = {
                    ...next[index],
                    materialName,
                  };
                  setRows(next);
                }}
              />
              <input
                type="number"
                min="0.001"
                step="any"
                value={row.quantityPerCraft}
                onChange={(event) => {
                  const next = [...rows];
                  next[index] = {
                    ...next[index],
                    quantityPerCraft: event.target.value,
                  };
                  setRows(next);
                }}
                required={index === 0}
              />
            </div>
          ))}
          <button
            type="button"
            className="btn-ghost"
            onClick={() =>
              setRows([...rows, { materialName: "", quantityPerCraft: "1" }])
            }
          >
            Add material row
          </button>
        </div>

        {error ? <p className="form-error">{error}</p> : null}
        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Add custom blueprint / mission"}
          </button>
        </div>
      </form>

      <ul className="summary-table" style={{ marginTop: "1.25rem" }}>
        {localOnly.length === 0 ? (
          <li>
            <span className="summary-stat">
              No local custom recipes yet. Live Wiki recipes appear in the
              planner above.
            </span>
          </li>
        ) : (
          localOnly.map((blueprint) => (
            <li key={blueprint.id}>
              <div className="entry-title-row">
                <span className="summary-name">
                  {blueprint.kind === "wikelo" ? "Wikelo" : "Blueprint"} ·{" "}
                  {blueprint.name}
                  {blueprint.is_seed ? " (seed fallback)" : " (local)"}
                </span>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={pending}
                  onClick={() => handleDelete(blueprint.id, blueprint.name)}
                >
                  Delete
                </button>
              </div>
              <span className="summary-stat">
                {blueprint.materials
                  .map(
                    (m) =>
                      `${m.material_name} × ${
                        Number.isInteger(m.quantity_per_craft)
                          ? m.quantity_per_craft
                          : m.quantity_per_craft.toFixed(2)
                      }`,
                  )
                  .join(" · ")}
              </span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
