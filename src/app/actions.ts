"use server";

import { revalidatePath } from "next/cache";
import {
  createMiningRun,
  deleteMiningRun,
  refineMiningLots,
  undoRefineMiningLots,
  updateMiningRun,
} from "@/lib/mining";
import type { MiningRunInput, RefineResult, RefineUndo } from "@/lib/mining-types";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function refresh() {
  revalidatePath("/");
  revalidatePath("/storage");
  revalidatePath("/craft");
}

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

export async function addMiningRunAction(
  input: MiningRunInput,
): Promise<ActionResult> {
  try {
    await createMiningRun(input);
    refresh();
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
    if (!(await updateMiningRun(runId, input))) {
      return { ok: false, error: "Entry not found." };
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not update entry.");
  }
}

export async function deleteMiningRunAction(
  runId: string,
): Promise<ActionResult> {
  try {
    if (!(await deleteMiningRun(runId))) {
      return { ok: false, error: "Entry not found." };
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not delete entry.");
  }
}

/** Marks lots refined; `quantity: null` refines the whole lot. */
export async function refineLotsAction(
  items: { id: string; quantity: number | null }[],
): Promise<RefineResult> {
  const result = await refineMiningLots(items);
  if (result.ok || result.undo) refresh();
  return result;
}

export async function undoRefineAction(
  undo: RefineUndo[],
): Promise<ActionResult> {
  const result = await undoRefineMiningLots(undo);
  refresh();
  return result;
}
