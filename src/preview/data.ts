"use client";

import { useEffect, useState } from "react";
import type { Blueprint } from "@/lib/blueprint-types";
import type { CraftCatalogPayload } from "@/lib/craft-catalog-types";
import type { FactionCatalogPayload } from "@/lib/faction-types";
import type { MinablesPayload } from "@/lib/minable-types";
import type { ScmdbCatalogPayload } from "@/lib/scmdb-types";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type CompactRecipe = {
  id: string;
  name: string;
  kind: Blueprint["kind"];
  description: string | null;
  materials: [string, number][];
};

type CompactCraftCatalog = Omit<CraftCatalogPayload, "recipes"> & {
  recipes: CompactRecipe[];
};

type Snapshots = {
  minables: MinablesPayload;
  "craft-catalog": CraftCatalogPayload;
  factions: FactionCatalogPayload;
  "scmdb-catalog": ScmdbCatalogPayload;
};

export type SnapshotName = keyof Snapshots;

const cache = new Map<SnapshotName, Promise<unknown>>();

function expandRecipes(compact: CompactCraftCatalog): CraftCatalogPayload {
  const stamp = compact.fetchedAt ?? new Date(0).toISOString();
  return {
    ...compact,
    recipes: compact.recipes.map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      kind: recipe.kind,
      description: recipe.description,
      is_seed: false,
      created_at: stamp,
      updated_at: stamp,
      materials: recipe.materials.map(([material_name, quantity_per_craft], i) => ({
        id: `${recipe.id}:${i}`,
        blueprint_id: recipe.id,
        material_name,
        quantity_per_craft,
      })),
    })),
  };
}

export function loadSnapshot<N extends SnapshotName>(
  name: N,
): Promise<Snapshots[N]> {
  let pending = cache.get(name);
  if (!pending) {
    pending = fetch(`${BASE_PATH}/preview-data/${name}.json`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Snapshot ${name} failed (HTTP ${response.status}).`);
        }
        return response.json();
      })
      .then((body) =>
        name === "craft-catalog"
          ? expandRecipes(body as CompactCraftCatalog)
          : body,
      )
      .catch((error: unknown) => {
        cache.delete(name);
        throw error;
      });
    cache.set(name, pending);
  }
  return pending as Promise<Snapshots[N]>;
}

export type SnapshotResult<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

export function useSnapshot<N extends SnapshotName>(
  name: N,
): SnapshotResult<Snapshots[N]> {
  const [result, setResult] = useState<SnapshotResult<Snapshots[N]>>({
    status: "loading",
  });
  useEffect(() => {
    let cancelled = false;
    loadSnapshot(name)
      .then((data) => {
        if (!cancelled) setResult({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setResult({
            status: "error",
            message: error instanceof Error ? error.message : "Load failed.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [name]);
  return result;
}
