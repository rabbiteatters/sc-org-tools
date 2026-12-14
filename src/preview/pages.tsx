"use client";

import { useMemo, type ReactNode } from "react";
import { SiteNav } from "@/components/site-nav";
import { CatalogView } from "@/components/views/catalog-view";
import { CraftView } from "@/components/views/craft-view";
import { MiningView } from "@/components/views/mining-view";
import { RepView } from "@/components/views/rep-view";
import { StorageView } from "@/components/views/storage-view";
import type { CraftCatalogPayload } from "@/lib/craft-catalog-types";
import { craftMaterialNames } from "@/lib/craft-materials";
import { materialInventory } from "@/lib/holdings";
import { craftedItemNames, lootItemNames } from "@/lib/storage-items";
import { buildLocationOptions } from "@/lib/location-groups";
import { FALLBACK_LOCATIONS } from "@/lib/locations-fallback";
import { useSnapshot, type SnapshotResult } from "./data";
import {
  joinedReputations,
  listInventory,
  sortedCrewmates,
  sortedMining,
} from "./queries";
import { PREVIEW_ORE_QUALITY } from "./ore-quality";
import type { PreviewState } from "./types";
import { usePreviewState } from "./use-preview-state";

/** Preview makes no network calls: the bundled snapshot is the location list. */
const PREVIEW_LOCATIONS = buildLocationOptions(FALLBACK_LOCATIONS);

type Active = "mining" | "storage" | "craft" | "rep" | "catalog";

function Pending({
  active,
  results,
}: {
  active: Active;
  results: SnapshotResult<unknown>[];
}): ReactNode {
  const failed = results.find((r) => r.status === "error");
  return (
    <div className="app-shell">
      <SiteNav active={active} />
      <section className="panel" aria-live="polite">
        {failed && failed.status === "error" ? (
          <p className="form-error" role="alert">
            Could not load preview data: {failed.message}
          </p>
        ) : (
          <p className="empty-state">Loading preview data…</p>
        )}
      </section>
    </div>
  );
}

function useDerived(state: PreviewState) {
  return useMemo(
    () => ({
      entries: sortedMining(state),
      inventory: listInventory(state),
      crewmates: sortedCrewmates(state),
      reputations: joinedReputations(state),
      crafts: [...state.crafts].sort((a, b) =>
        b.completed_at.localeCompare(a.completed_at),
      ),
      localBlueprints: [...state.blueprints].sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
      ),
    }),
    [state],
  );
}

function sortRecipes(recipes: CraftCatalogPayload["recipes"]) {
  return [...recipes].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "wikelo" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function PreviewMiningPage() {
  const state = usePreviewState();
  const derived = useDerived(state);
  const minables = useSnapshot("minables");
  const catalog = useSnapshot("craft-catalog");
  const craftMaterials = useMemo(
    () =>
      craftMaterialNames([
        ...(catalog.status === "ready" ? catalog.data.recipes : []),
        ...state.blueprints,
      ]),
    [catalog, state.blueprints],
  );

  if (minables.status !== "ready" || catalog.status !== "ready") {
    return <Pending active="mining" results={[minables, catalog]} />;
  }
  return (
    <MiningView
      entries={derived.entries}
      inventory={materialInventory(derived.inventory, state.stock, derived.entries)}
      minables={minables.data}
      oreQuality={PREVIEW_ORE_QUALITY}
      locations={PREVIEW_LOCATIONS}
      craftMaterials={craftMaterials}
    />
  );
}

export function PreviewStoragePage() {
  const state = usePreviewState();
  const derived = useDerived(state);
  const minables = useSnapshot("minables");
  const catalog = useSnapshot("craft-catalog");
  const recipes = useMemo(
    () => [
      ...(catalog.status === "ready" ? catalog.data.recipes : []),
      ...state.blueprints,
    ],
    [catalog, state.blueprints],
  );
  const names = useMemo(() => {
    const materialNames = [
      ...(minables.status === "ready" ? minables.data.materials.map((m) => m.name) : []),
      ...craftMaterialNames(recipes),
    ];
    return {
      materialNames,
      lootNames: lootItemNames(recipes, materialNames),
      craftedNames: craftedItemNames(recipes),
    };
  }, [minables, recipes]);

  if (minables.status !== "ready" || catalog.status !== "ready") {
    return <Pending active="storage" results={[minables, catalog]} />;
  }
  return (
    <StorageView
      entries={derived.entries}
      inventory={derived.inventory}
      stock={state.stock}
      crewmates={derived.crewmates}
      {...names}
    />
  );
}

export function PreviewCraftPage() {
  const state = usePreviewState();
  const derived = useDerived(state);
  const minables = useSnapshot("minables");
  const snapshot = useSnapshot("craft-catalog");
  const base = snapshot.status === "ready" ? snapshot.data : null;

  const catalog = useMemo<CraftCatalogPayload | null>(() => {
    if (!base) return null;
    const recipes = sortRecipes([...base.recipes, ...state.blueprints]);
    return {
      ...base,
      recipes,
      counts: {
        ...base.counts,
        local: state.blueprints.length,
        total: recipes.length,
      },
    };
  }, [base, state.blueprints]);

  if (minables.status !== "ready" || !catalog) {
    return <Pending active="craft" results={[minables, snapshot]} />;
  }
  return (
    <CraftView
      catalog={catalog}
      inventory={derived.inventory}
      crafts={derived.crafts}
      localBlueprints={derived.localBlueprints}
      minables={minables.data}
      entries={derived.entries}
    />
  );
}

export function PreviewRepPage() {
  const derived = useDerived(usePreviewState());
  const factions = useSnapshot("factions");

  if (factions.status !== "ready") {
    return <Pending active="rep" results={[factions]} />;
  }
  return (
    <RepView
      catalog={factions.data}
      crewmates={derived.crewmates}
      reputations={derived.reputations}
    />
  );
}

export function PreviewCatalogPage() {
  const derived = useDerived(usePreviewState());
  const catalog = useSnapshot("scmdb-catalog");

  if (catalog.status !== "ready") {
    return <Pending active="catalog" results={[catalog]} />;
  }
  return (
    <CatalogView
      catalog={catalog.data}
      crewmates={derived.crewmates}
      reputations={derived.reputations}
      inventory={derived.inventory}
    />
  );
}
