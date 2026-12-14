import {
  isUnrefinedLot,
  planRefine,
  refineMessage,
  roundQty,
  runIdOf,
  validateRun,
  type RefineDone,
} from "@/lib/mining-run";
import type {
  MiningEntry,
  MiningRunInput,
  RefineItem,
  RefineResult,
  RefineUndo,
} from "@/lib/mining-types";
import { findRefinery, resolveRefineRecord } from "@/lib/refinery";
import { mutatePreviewState, newId } from "./store";
import type { PreviewState } from "./types";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

const NO_REFINE: Partial<MiningEntry> = {
  refinery_location: null,
  refine_method: null,
  refine_yield: null,
  refined_input_quantity: null,
  refined_at: null,
};

function lotRows(
  runId: string,
  data: MiningRunInput,
  lots: MiningRunInput["lots"],
  base: { minedAt: string; now: string },
): MiningEntry[] {
  return lots.map((lot) => ({
    id: newId(),
    run_id: runId,
    material_name: lot.materialName,
    material_type: lot.materialType ?? null,
    quantity: lot.quantity,
    ore_quality: lot.oreQuality,
    quality: null,
    source: data.source ?? "mined",
    location: data.location ?? null,
    session_name: data.sessionName ?? null,
    notes: data.notes ?? null,
    mined_at: base.minedAt,
    created_at: base.now,
    updated_at: base.now,
  }));
}

export async function addMiningRunAction(
  input: MiningRunInput,
): Promise<ActionResult> {
  try {
    const data = validateRun(input);
    const now = new Date().toISOString();
    const rows = lotRows(newId(), data, data.lots, {
      minedAt: data.minedAt || now,
      now,
    });
    mutatePreviewState((state) => ({ ...state, mining: [...rows, ...state.mining] }));
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not save entry.");
  }
}

export async function updateMiningRunAction(
  runId: string,
  input: MiningRunInput,
): Promise<ActionResult> {
  try {
    const data = validateRun(input);
    const now = new Date().toISOString();
    let found = false;
    mutatePreviewState((state) => {
      const existing = state.mining.filter((entry) => runIdOf(entry) === runId);
      if (existing.length === 0) return state;
      found = true;
      const minedAt = data.minedAt || existing[0].mined_at;
      const byId = new Map(existing.map((entry) => [entry.id, entry]));
      const kept = new Set<string>();
      const updated = new Map<string, MiningEntry>();
      for (const lot of data.lots) {
        const old = lot.id ? byId.get(lot.id) : undefined;
        if (!old) continue;
        kept.add(old.id);
        const unrefined = isUnrefinedLot({
          material_name: lot.materialName,
          material_type: lot.materialType ?? null,
        });
        updated.set(old.id, {
          ...old,
          ...(unrefined ? NO_REFINE : {}),
          run_id: runId,
          material_name: lot.materialName,
          material_type: lot.materialType ?? null,
          quantity: lot.quantity,
          ore_quality: lot.oreQuality,
          source: data.source ?? "mined",
          location: data.location ?? null,
          session_name: data.sessionName ?? null,
          notes: data.notes ?? null,
          mined_at: minedAt,
          updated_at: now,
        });
      }
      const added = lotRows(
        runId,
        data,
        data.lots.filter((lot) => !lot.id || !byId.has(lot.id)),
        { minedAt, now },
      );
      const mining = state.mining
        .filter((entry) => runIdOf(entry) !== runId || kept.has(entry.id))
        .map((entry) => updated.get(entry.id) ?? entry);
      return { ...state, mining: [...added, ...mining] };
    });
    return found ? { ok: true } : { ok: false, error: "Entry not found." };
  } catch (error) {
    return fail(error, "Could not update entry.");
  }
}

export async function deleteMiningRunAction(
  runId: string,
): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const mining = state.mining.filter((entry) => runIdOf(entry) !== runId);
      found = mining.length !== state.mining.length;
      return { ...state, mining };
    });
    return found ? { ok: true } : { ok: false, error: "Entry not found." };
  } catch (error) {
    return fail(error, "Could not delete entry.");
  }
}

type Done = { undo: RefineUndo; done: RefineDone };

function refineIn(
  state: PreviewState,
  item: RefineItem,
): { state: PreviewState; step: Done } {
  const lot = state.mining.find((entry) => entry.id === item.id);
  if (!lot) throw new Error("Entry not found.");
  const suggested = resolveRefineRecord(item, lot.material_name);
  const siblings = state.mining.filter(
    (entry) => runIdOf(entry) === runIdOf(lot),
  );
  const plan = planRefine(lot, siblings, item.quantity, suggested, item.output);
  const record = plan.record;
  const now = new Date().toISOString();
  const done: RefineDone = {
    name: plan.targetName,
    input: plan.inputQuantity,
    output: plan.quantity,
    record,
    adjusted: plan.adjusted,
  };
  if (plan.mode === "convert") {
    return {
      state: {
        ...state,
        mining: state.mining.map((entry) =>
          entry.id === lot.id
            ? {
                ...entry,
                material_name: plan.targetName,
                material_type: plan.targetType,
                quantity: plan.quantity,
                refinery_location: record.refineryLocation,
                refine_method: record.method,
                refine_yield: record.yield,
                refined_input_quantity: plan.inputQuantity,
                refined_at: now,
                updated_at: now,
              }
            : entry,
        ),
      },
      step: {
        undo: {
          kind: "convert",
          id: lot.id,
          fromName: lot.material_name,
          fromType: lot.material_type,
          fromQuantity: plan.inputQuantity,
        },
        done,
      },
    };
  }
  const created: MiningEntry | null = plan.mergeIntoId
    ? null
    : {
        ...lot,
        id: newId(),
        run_id: runIdOf(lot),
        material_name: plan.targetName,
        material_type: plan.targetType,
        quantity: plan.quantity,
        refinery_location: record.refineryLocation,
        refine_method: record.method,
        refine_yield: record.yield,
        refined_input_quantity: plan.inputQuantity,
        refined_at: now,
        created_at: now,
        updated_at: now,
      };
  const targetId = plan.mergeIntoId ?? (created as MiningEntry).id;
  const mining = state.mining.map((entry) => {
    if (entry.id === lot.id) {
      return { ...entry, quantity: plan.remaining, updated_at: now };
    }
    if (entry.id === plan.mergeIntoId) {
      return {
        ...entry,
        quantity: roundQty(entry.quantity + plan.quantity),
        refined_input_quantity: roundQty(
          (entry.refined_input_quantity ?? 0) + plan.inputQuantity,
        ),
        updated_at: now,
      };
    }
    return entry;
  });
  return {
    state: { ...state, mining: created ? [created, ...mining] : mining },
    step: {
      undo: {
        kind: "split",
        sourceId: lot.id,
        targetId,
        quantity: plan.quantity,
        inputQuantity: plan.inputQuantity,
      },
      done,
    },
  };
}

export async function refineLotsAction(
  items: RefineItem[],
): Promise<RefineResult> {
  if (items.length === 0) return { ok: false, error: "Nothing to refine." };
  const steps: Done[] = [];
  let failure: string | null = null;
  mutatePreviewState((state) => {
    let next = state;
    try {
      for (const item of items) {
        const result = refineIn(next, item);
        next = result.state;
        steps.push(result.step);
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : "Could not refine.";
    }
    return next;
  });
  if (failure) {
    return {
      ok: false,
      error: failure,
      undo: steps.length > 0 ? steps.map((step) => step.undo) : undefined,
    };
  }
  return {
    ok: true,
    undo: steps.map((step) => step.undo),
    refined: roundQty(steps.reduce((sum, step) => sum + step.done.output, 0)),
    message: refineMessage(steps.map((step) => step.done)),
  };
}

function undoIn(state: PreviewState, undo: RefineUndo): PreviewState {
  const now = new Date().toISOString();
  if (undo.kind === "convert") {
    if (!state.mining.some((entry) => entry.id === undo.id)) {
      throw new Error("The refined lot no longer exists.");
    }
    return {
      ...state,
      mining: state.mining.map((entry) =>
        entry.id === undo.id
          ? {
              ...entry,
              ...NO_REFINE,
              material_name: undo.fromName,
              material_type: undo.fromType,
              quantity: undo.fromQuantity,
              updated_at: now,
            }
          : entry,
      ),
    };
  }
  const source = state.mining.find((entry) => entry.id === undo.sourceId);
  const target = state.mining.find((entry) => entry.id === undo.targetId);
  if (!source || !target || target.quantity < undo.quantity - 1e-6) {
    throw new Error("The lots changed since refining, so it cannot be undone.");
  }
  const left = roundQty(target.quantity - undo.quantity);
  return {
    ...state,
    mining: state.mining
      .filter((entry) => entry.id !== target.id || left > 0)
      .map((entry) => {
        if (entry.id === source.id) {
          return {
            ...entry,
            quantity: roundQty(entry.quantity + undo.inputQuantity),
            updated_at: now,
          };
        }
        if (entry.id === target.id) {
          return {
            ...entry,
            quantity: left,
            refined_input_quantity: Math.max(
              roundQty((entry.refined_input_quantity ?? 0) - undo.inputQuantity),
              0,
            ),
            updated_at: now,
          };
        }
        return entry;
      }),
  };
}

export async function undoRefineAction(
  undo: RefineUndo[],
): Promise<ActionResult> {
  let failure: string | null = null;
  mutatePreviewState((state) => {
    let next = state;
    try {
      for (const step of [...undo].reverse()) next = undoIn(next, step);
    } catch (error) {
      failure = error instanceof Error ? error.message : "Could not undo.";
      return state;
    }
    return next;
  });
  return failure ? { ok: false, error: failure } : { ok: true };
}

/** Sets (or with null clears) the org base location, the default refinery. */
export async function setBaseLocationAction(
  location: string | null,
): Promise<ActionResult> {
  const value = location?.trim() || null;
  const refinery = value ? findRefinery(value) : null;
  if (value && !refinery) {
    return { ok: false, error: `${value} has no refinery, so it cannot be the base location.` };
  }
  mutatePreviewState((state) => ({
    ...state,
    settings: { ...state.settings, baseLocation: refinery?.name ?? null },
  }));
  return { ok: true };
}
