"use server";

import { revalidatePath } from "next/cache";
import {
  createMiningRun,
  deleteMiningRun,
  refineMiningLots,
  undoRefineMiningLots,
  updateMiningRun,
} from "@/lib/mining";
import type { MiningRunInput, RefineItem, RefineResult, RefineUndo } from "@/lib/mining-types";
import { setBaseLocation } from "@/lib/settings";
import { paths } from "@/lib/app-paths";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function refresh() {
  revalidatePath(paths.mining);
  revalidatePath(paths.storage);
  revalidatePath(paths.craft);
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
    const { currentVisibilityContext } = await import("@/lib/auth/visibility");
    const ctx = await currentVisibilityContext();
    await createMiningRun({
      ...input,
      ownerDiscordId: input.ownerDiscordId ?? ctx.discordId,
      visibility: input.visibility ?? ctx.defaultShare.visibility,
      sharedOrgSids: input.sharedOrgSids ?? ctx.defaultShare.sharedOrgSids,
    });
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

/** Marks lots refined at a refinery with a method; `quantity: null` refines the whole lot. */
export async function refineLotsAction(
  items: RefineItem[],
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

/** Sets (or with null clears) default refinery: selected org when in org view, else personal. */
export async function setBaseLocationAction(
  location: string | null,
): Promise<ActionResult> {
  try {
    const { currentAccount } = await import("@/lib/auth/accounts");
    const { updateOrgLocations } = await import("@/lib/auth/linking");
    const row = await currentAccount();
    const sid = row?.selected_org_sid?.trim().toUpperCase() || null;
    if (row && sid) {
      const result = await updateOrgLocations(row, sid, {
        defaultRefineryLocation: location,
      });
      if (!result.ok) return { ok: false, error: result.error };
    } else {
      await setBaseLocation(location);
    }
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not save the base location.");
  }
}
