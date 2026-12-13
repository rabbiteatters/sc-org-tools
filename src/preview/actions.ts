import {
  isPickedUpQuality,
  PICKED_UP_QUALITIES,
  type MiningEntry,
  type MiningInput,
  type MiningSource,
} from "@/lib/mining-types";
import { QUALITY_MAX } from "@/lib/ore-quality-types";
import { mutatePreviewState, newId } from "./store";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function readForm(formData: FormData): MiningInput {
  return {
    materialName: String(formData.get("materialName") ?? ""),
    materialType: String(formData.get("materialType") ?? ""),
    quantity: Number(formData.get("quantity")),
    oreQuality: String(formData.get("quality") ?? "").trim() === ""
      ? Number.NaN
      : Number(formData.get("quality")),
    source: String(formData.get("source") ?? "mined") as MiningSource,
    location: String(formData.get("location") ?? ""),
    sessionName: String(formData.get("sessionName") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    minedAt: String(formData.get("minedAt") ?? ""),
  };
}

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function validate(input: MiningInput): MiningInput {
  const materialName = input.materialName.trim();
  if (!materialName) throw new Error("Material name is required.");
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error("Quantity must be greater than zero.");
  }
  if (
    !Number.isFinite(input.oreQuality) ||
    input.oreQuality < 0 ||
    input.oreQuality > QUALITY_MAX
  ) {
    throw new Error(`Quality must be between 0 and ${QUALITY_MAX}.`);
  }
  const source = input.source ?? "mined";
  if (source !== "mined" && source !== "picked_up") {
    throw new Error("Source must be mined or picked up.");
  }
  const oreQuality = Math.round(input.oreQuality);
  if (source === "picked_up" && !isPickedUpQuality(oreQuality)) {
    throw new Error(
      `Picked up items have a quality of ${PICKED_UP_QUALITIES.join(" or ")}.`,
    );
  }
  return { ...input, materialName, source, oreQuality };
}

function fields(input: MiningInput) {
  return {
    material_name: input.materialName,
    material_type: cleanOptional(input.materialType),
    quantity: input.quantity,
    ore_quality: input.oreQuality,
    source: input.source ?? "mined",
    location: cleanOptional(input.location),
    session_name: cleanOptional(input.sessionName),
    notes: cleanOptional(input.notes),
    mined_at: input.minedAt?.trim() || new Date().toISOString(),
  };
}

function fail(error: unknown, fallback: string): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

export async function addMiningEntryAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const data = fields(validate(readForm(formData)));
    const now = new Date().toISOString();
    const entry: MiningEntry = {
      id: newId(),
      ...data,
      quality: null,
      created_at: now,
      updated_at: now,
    };
    mutatePreviewState((state) => ({ ...state, mining: [entry, ...state.mining] }));
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not save entry.");
  }
}

export async function updateMiningEntryAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const data = fields(validate(readForm(formData)));
    let found = false;
    mutatePreviewState((state) => ({
      ...state,
      mining: state.mining.map((entry) => {
        if (entry.id !== id) return entry;
        found = true;
        return { ...entry, ...data, updated_at: new Date().toISOString() };
      }),
    }));
    return found ? { ok: true } : { ok: false, error: "Entry not found." };
  } catch (error) {
    return fail(error, "Could not update entry.");
  }
}

export async function deleteMiningEntryAction(
  id: string,
): Promise<ActionResult> {
  try {
    let found = false;
    mutatePreviewState((state) => {
      const mining = state.mining.filter((entry) => entry.id !== id);
      found = mining.length !== state.mining.length;
      return { ...state, mining };
    });
    return found ? { ok: true } : { ok: false, error: "Entry not found." };
  } catch (error) {
    return fail(error, "Could not delete entry.");
  }
}
