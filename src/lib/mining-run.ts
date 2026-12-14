import {
  baseMaterialName,
  classifyMaterialForm,
  isPureName,
  materialTypeForForm,
  RAW_ONLY_NAMES,
} from "./material-form";
import {
  isPickedUpQuality,
  PICKED_UP_QUALITIES,
  type MiningEntry,
  type MiningLotInput,
  type MiningRun,
  type MiningRunInput,
} from "./mining-types";
import { QUALITY_MAX } from "./ore-quality-types";

/*
 * Pure rules for runs (entries with several lots) and refining. The server
 * (lib/mining.ts) and the static preview (src/preview) both apply them, so
 * the two stay in step.
 */

const QTY_PRECISION = 1_000_000;

/** Quantities are doubles; rounding keeps refine and undo from leaving dust behind. */
export function roundQty(value: number): number {
  return Math.round(value * QTY_PRECISION) / QTY_PRECISION;
}

export function runIdOf(entry: Pick<MiningEntry, "id" | "run_id">): string {
  return entry.run_id || entry.id;
}

/** Folds lots into runs, in the order the runs first appear. */
export function groupRuns(entries: MiningEntry[]): MiningRun[] {
  const runs = new Map<string, MiningRun>();
  for (const entry of entries) {
    const id = runIdOf(entry);
    const run = runs.get(id);
    if (run) {
      run.lots.push(entry);
      continue;
    }
    runs.set(id, {
      id,
      lots: [entry],
      source: entry.source,
      location: entry.location,
      session_name: entry.session_name,
      notes: entry.notes,
      mined_at: entry.mined_at,
    });
  }
  return [...runs.values()];
}

function cleanOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : undefined;
}

export function validateLot(
  lot: MiningLotInput,
  source: "mined" | "picked_up",
): MiningLotInput {
  const materialName = lot.materialName.trim();
  if (!materialName) {
    throw new Error("Material name is required.");
  }
  if (!Number.isFinite(lot.quantity) || lot.quantity <= 0) {
    throw new Error(`Quantity for ${materialName} must be greater than zero.`);
  }
  if (
    !Number.isFinite(lot.oreQuality) ||
    lot.oreQuality < 0 ||
    lot.oreQuality > QUALITY_MAX
  ) {
    throw new Error(
      `Quality for ${materialName} must be between 0 and ${QUALITY_MAX}.`,
    );
  }
  const oreQuality = Math.round(lot.oreQuality);
  if (source === "picked_up" && !isPickedUpQuality(oreQuality)) {
    throw new Error(
      `Picked up items have a quality of ${PICKED_UP_QUALITIES.join(" or ")}.`,
    );
  }
  return {
    ...lot,
    materialName,
    materialType: cleanOptional(lot.materialType),
    oreQuality,
  };
}

export function validateRun(input: MiningRunInput): MiningRunInput {
  if (!Array.isArray(input.lots) || input.lots.length === 0) {
    throw new Error("Add at least one material with a quantity and quality.");
  }
  const source = input.source ?? "mined";
  if (source !== "mined" && source !== "picked_up") {
    throw new Error("Source must be mined or picked up.");
  }
  return {
    source,
    location: cleanOptional(input.location),
    sessionName: cleanOptional(input.sessionName),
    notes: cleanOptional(input.notes),
    minedAt: cleanOptional(input.minedAt),
    lots: input.lots.map((lot) => validateLot(lot, source)),
  };
}

/** True when the lot is unrefined (raw/ore). */
export function isUnrefinedLot(
  entry: Pick<MiningEntry, "material_name" | "material_type">,
): boolean {
  return (
    classifyMaterialForm({
      name: entry.material_name,
      materialType: entry.material_type,
    }) === "raw"
  );
}

const RAW_ONLY_KEYS = new Set(RAW_ONLY_NAMES.map((name) => name.toLowerCase()));

/** Stored type with the state swapped, keeping a category such as "Ore" or "Gem". */
export function retypeForForm(
  type: string | null | undefined,
  form: "raw" | "refined",
): string {
  const category = type?.split("·")[1]?.trim();
  return materialTypeForForm(form, category);
}

/**
 * Name and type a lot has once refined, or null when it cannot be refined
 * (already refined, or an unrefined-only item such as Inert Materials).
 */
export function refinedTarget(
  entry: Pick<MiningEntry, "material_name" | "material_type">,
): { name: string; type: string } | null {
  if (!isUnrefinedLot(entry)) return null;
  const name = entry.material_name.trim();
  if (isPureName(name) || RAW_ONLY_KEYS.has(name.toLowerCase())) return null;
  return {
    name: baseMaterialName(name),
    type: retypeForForm(entry.material_type, "refined"),
  };
}

export function canRefine(
  entry: Pick<MiningEntry, "material_name" | "material_type">,
): boolean {
  return refinedTarget(entry) != null;
}

export type RefinePlan =
  | {
      mode: "convert";
      targetName: string;
      targetType: string;
      quantity: number;
    }
  | {
      mode: "split";
      targetName: string;
      targetType: string;
      quantity: number;
      /** Remaining unrefined quantity left on the source lot. */
      remaining: number;
      /** Refined lot of the same entry and quality to add to instead of creating one. */
      mergeIntoId: string | null;
    };

/**
 * Decides how to refine `quantity` of a lot (null or the whole amount converts
 * the lot in place; less splits it). Splits join an existing refined lot of the
 * same entry, name, quality, source and holder instead of creating a twin.
 */
export function planRefine(
  lot: MiningEntry,
  siblings: MiningEntry[],
  quantity: number | null,
): RefinePlan {
  const target = refinedTarget(lot);
  if (!target) {
    throw new Error(
      isUnrefinedLot(lot)
        ? `${lot.material_name} has no refined form.`
        : `${lot.material_name} is already refined.`,
    );
  }
  const total = roundQty(lot.quantity);
  const amount = quantity == null ? total : roundQty(quantity);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Quantity to refine must be greater than zero.");
  }
  if (amount > total) {
    throw new Error(`Only ${total} SCU of ${lot.material_name} to refine.`);
  }
  if (amount === total) {
    return {
      mode: "convert",
      targetName: target.name,
      targetType: target.type,
      quantity: total,
    };
  }
  const twin = siblings.find(
    (other) =>
      other.id !== lot.id &&
      runIdOf(other) === runIdOf(lot) &&
      other.material_name.toLowerCase() === target.name.toLowerCase() &&
      other.ore_quality === lot.ore_quality &&
      other.source === lot.source &&
      (other.holder_id ?? null) === (lot.holder_id ?? null) &&
      Boolean(other.shared) === Boolean(lot.shared) &&
      !isUnrefinedLot(other),
  );
  return {
    mode: "split",
    targetName: target.name,
    targetType: target.type,
    quantity: amount,
    remaining: roundQty(total - amount),
    mergeIntoId: twin?.id ?? null,
  };
}

export function refineMessage(
  lots: { name: string; quantity: number }[],
): string {
  const total = roundQty(lots.reduce((sum, lot) => sum + lot.quantity, 0));
  if (lots.length === 1) {
    return `Refined ${total} SCU of ${lots[0].name}.`;
  }
  return `Refined ${total} SCU across ${lots.length} lots.`;
}
