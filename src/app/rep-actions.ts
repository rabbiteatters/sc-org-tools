"use server";

import { revalidatePath } from "next/cache";
import { getFactionCatalog, findFaction } from "@/lib/faction-catalog";
import { standingForValue } from "@/lib/rep-standing";
import {
  createCrewmate,
  deleteCrewmate,
  deleteReputation,
  updateCrewmate,
  upsertReputation,
} from "@/lib/reputations";
import { paths } from "@/lib/app-paths";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function revalidateRep() {
  revalidatePath(paths.rep);
}

export async function addCrewmateAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await createCrewmate({
      name: String(formData.get("name") ?? ""),
      callsign: String(formData.get("callsign") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    revalidateRep();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not add crewmate.",
    };
  }
}

export async function updateCrewmateAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const updated = await updateCrewmate(id, {
      name: String(formData.get("name") ?? ""),
      callsign: String(formData.get("callsign") ?? ""),
      notes: String(formData.get("notes") ?? ""),
    });
    if (!updated) return { ok: false, error: "Crewmate not found." };
    revalidateRep();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not update crewmate.",
    };
  }
}

export async function deleteCrewmateAction(id: string): Promise<ActionResult> {
  try {
    const deleted = await deleteCrewmate(id);
    if (!deleted) return { ok: false, error: "Crewmate not found." };
    revalidateRep();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not delete crewmate.",
    };
  }
}

export async function upsertReputationAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const factionId = String(formData.get("factionId") ?? "").trim();
    const catalog = await getFactionCatalog();
    const faction = findFaction(catalog, factionId);
    const factionName =
      faction?.name ?? String(formData.get("factionName") ?? "").trim();
    if (!factionName) {
      return { ok: false, error: "Faction is required." };
    }
    const repValue = Number(formData.get("repValue"));
    const standingLabel =
      String(formData.get("standingLabel") ?? "").trim() ||
      (faction
        ? standingForValue(faction.standings, repValue) ?? undefined
        : undefined);

    await upsertReputation({
      crewmateId: String(formData.get("crewmateId") ?? ""),
      factionId,
      factionName,
      repValue,
      standingLabel,
      notes: String(formData.get("notes") ?? ""),
    });
    revalidateRep();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Could not save reputation.",
    };
  }
}

export async function deleteReputationAction(
  id: string,
): Promise<ActionResult> {
  try {
    const deleted = await deleteReputation(id);
    if (!deleted) return { ok: false, error: "Reputation entry not found." };
    revalidateRep();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Could not delete reputation entry.",
    };
  }
}
