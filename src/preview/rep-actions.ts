import type { Crewmate } from "@/lib/faction-types";
import { standingForValue } from "@/lib/rep-standing";
import { loadSnapshot } from "./data";
import { mutatePreviewState, newId } from "./store";
import type { PreviewReputation } from "./types";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

function optional(value: FormDataEntryValue | null): string | null {
  const trimmed = String(value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readCrewmate(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Crewmate name is required.");
  return {
    name,
    callsign: optional(formData.get("callsign")),
    notes: optional(formData.get("notes")),
  };
}

export async function addCrewmateAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const data = readCrewmate(formData);
    const now = new Date().toISOString();
    const crewmate: Crewmate = {
      id: newId(),
      ...data,
      created_at: now,
      updated_at: now,
    };
    let duplicate = false;
    mutatePreviewState((state) => {
      duplicate = state.crewmates.some(
        (c) => c.name.toLowerCase() === data.name.toLowerCase(),
      );
      if (duplicate) return state;
      return { ...state, crewmates: [...state.crewmates, crewmate] };
    });
    if (duplicate) {
      throw new Error(`Crewmate "${data.name}" already exists.`);
    }
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not add crewmate.");
  }
}

export async function updateCrewmateAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const data = readCrewmate(formData);
    let found = false;
    let duplicate = false;
    mutatePreviewState((state) => {
      duplicate = state.crewmates.some(
        (c) => c.id !== id && c.name.toLowerCase() === data.name.toLowerCase(),
      );
      if (duplicate) return state;
      return {
        ...state,
        crewmates: state.crewmates.map((c) => {
          if (c.id !== id) return c;
          found = true;
          return { ...c, ...data, updated_at: new Date().toISOString() };
        }),
      };
    });
    if (duplicate) throw new Error(`Crewmate "${data.name}" already exists.`);
    return found ? { ok: true } : { ok: false, error: "Crewmate not found." };
  } catch (error) {
    return fail(error, "Could not update crewmate.");
  }
}

export async function deleteCrewmateAction(id: string): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const crewmates = state.crewmates.filter((c) => c.id !== id);
      found = crewmates.length !== state.crewmates.length;
      return {
        ...state,
        crewmates,
        reputations: state.reputations.filter((r) => r.crewmate_id !== id),
      };
    });
    return found ? { ok: true } : { ok: false, error: "Crewmate not found." };
  } catch (error) {
    return fail(error, "Could not delete crewmate.");
  }
}

export async function upsertReputationAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const factionId = String(formData.get("factionId") ?? "").trim();
    const catalog = await loadSnapshot("factions");
    const faction = catalog.factions.find((f) => f.id === factionId) ?? null;
    const factionName =
      faction?.name ?? String(formData.get("factionName") ?? "").trim();
    if (!factionName) return { ok: false, error: "Faction is required." };
    const crewmateId = String(formData.get("crewmateId") ?? "").trim();
    const repValue = Number(formData.get("repValue"));
    if (!crewmateId) throw new Error("Crewmate is required.");
    if (!factionId) throw new Error("Faction is required.");
    if (!Number.isFinite(repValue)) {
      throw new Error("Reputation value must be a number.");
    }
    const standingLabel =
      optional(formData.get("standingLabel")) ??
      (faction ? standingForValue(faction.standings, repValue) : null);
    const notes = optional(formData.get("notes"));

    let crewFound = true;
    mutatePreviewState((state) => {
      if (!state.crewmates.some((c) => c.id === crewmateId)) {
        crewFound = false;
        return state;
      }
      const now = new Date().toISOString();
      const existing = state.reputations.find(
        (r) => r.crewmate_id === crewmateId && r.faction_id === factionId,
      );
      if (existing) {
        return {
          ...state,
          reputations: state.reputations.map((r) =>
            r.id === existing.id
              ? {
                  ...r,
                  faction_name: factionName,
                  rep_value: repValue,
                  standing_label: standingLabel,
                  notes,
                  updated_at: now,
                }
              : r,
          ),
        };
      }
      const created: PreviewReputation = {
        id: newId(),
        crewmate_id: crewmateId,
        faction_id: factionId,
        faction_name: factionName,
        rep_value: repValue,
        standing_label: standingLabel,
        notes,
        created_at: now,
        updated_at: now,
      };
      return { ...state, reputations: [...state.reputations, created] };
    });
    if (!crewFound) throw new Error("Crewmate not found.");
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not save reputation.");
  }
}

export async function deleteReputationAction(
  id: string,
): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const reputations = state.reputations.filter((r) => r.id !== id);
      found = reputations.length !== state.reputations.length;
      return { ...state, reputations };
    });
    return found
      ? { ok: true }
      : { ok: false, error: "Reputation entry not found." };
  } catch (error) {
    return fail(error, "Could not delete reputation entry.");
  }
}
