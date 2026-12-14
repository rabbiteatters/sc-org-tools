import {
  planRefine,
  refineMessage,
  roundQty,
  runIdOf,
  validateRun,
} from "@/lib/mining-run";
import type {
  MiningEntry,
  MiningRunInput,
  RefineResult,
  RefineUndo,
} from "@/lib/mining-types";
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
        updated.set(old.id, {
          ...old,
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

type Done = { undo: RefineUndo; name: string; quantity: number };

function refineIn(
  state: PreviewState,
  id: string,
  quantity: number | null,
): { state: PreviewState; done: Done } {
  const lot = state.mining.find((entry) => entry.id === id);
  if (!lot) throw new Error("Entry not found.");
  const siblings = state.mining.filter(
    (entry) => runIdOf(entry) === runIdOf(lot),
  );
  const plan = planRefine(lot, siblings, quantity);
  const now = new Date().toISOString();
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
                updated_at: now,
              }
            : entry,
        ),
      },
      done: {
        undo: {
          kind: "convert",
          id: lot.id,
          fromName: lot.material_name,
          fromType: lot.material_type,
        },
        name: plan.targetName,
        quantity: plan.quantity,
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
        updated_at: now,
      };
    }
    return entry;
  });
  return {
    state: { ...state, mining: created ? [created, ...mining] : mining },
    done: {
      undo: { kind: "split", sourceId: lot.id, targetId, quantity: plan.quantity },
      name: plan.targetName,
      quantity: plan.quantity,
    },
  };
}

export async function refineLotsAction(
  items: { id: string; quantity: number | null }[],
): Promise<RefineResult> {
  if (items.length === 0) return { ok: false, error: "Nothing to refine." };
  const done: Done[] = [];
  let failure: string | null = null;
  mutatePreviewState((state) => {
    let next = state;
    try {
      for (const item of items) {
        const step = refineIn(next, item.id, item.quantity);
        next = step.state;
        done.push(step.done);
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
      undo: done.length > 0 ? done.map((d) => d.undo) : undefined,
    };
  }
  return {
    ok: true,
    undo: done.map((d) => d.undo),
    refined: roundQty(done.reduce((sum, d) => sum + d.quantity, 0)),
    message: refineMessage(done),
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
              material_name: undo.fromName,
              material_type: undo.fromType,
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
          return { ...entry, quantity: roundQty(entry.quantity + undo.quantity), updated_at: now };
        }
        if (entry.id === target.id) return { ...entry, quantity: left, updated_at: now };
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
