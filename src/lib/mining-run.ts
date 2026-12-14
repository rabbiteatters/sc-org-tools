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
import { formatPercent, refinedQuantity, type RefineRecord } from "./refinery";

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
      /** Unrefined SCU consumed. */
      inputQuantity: number;
      /** Refined SCU produced (input times yield). */
      quantity: number;
      record: RefineRecord;
      /** True when the refined SCU was typed in instead of using the suggested yield. */
      adjusted: boolean;
    }
  | {
      mode: "split";
      targetName: string;
      targetType: string;
      inputQuantity: number;
      quantity: number;
      record: RefineRecord;
      adjusted: boolean;
      /** Remaining unrefined quantity left on the source lot. */
      remaining: number;
      /** Refined lot of the same entry, quality and refine record to add to instead of creating one. */
      mergeIntoId: string | null;
    };

const YIELD_EPSILON = 1e-9;

function sameRecord(entry: MiningEntry, record: RefineRecord): boolean {
  return (
    (entry.refinery_location ?? null) === record.refineryLocation &&
    (entry.refine_method ?? null) === record.method &&
    Math.abs((entry.refine_yield ?? -1) - record.yield) < YIELD_EPSILON
  );
}

/**
 * Decides how to refine `quantity` of a lot (null or the whole amount converts
 * the lot in place; less splits it). The refined quantity is the input times
 * the record's yield, unless `outputOverride` gives the refined SCU the user
 * chose; the yield actually achieved is then stored. Splits join an existing refined lot of the same entry,
 * name, quality, source, holder and refine record instead of creating a twin.
 */
export function planRefine(
  lot: MiningEntry,
  siblings: MiningEntry[],
  quantity: number | null,
  suggested: RefineRecord,
  outputOverride?: number | null,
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
  const adjusted = outputOverride != null;
  const output = adjusted ? roundQty(outputOverride) : refinedQuantity(amount, suggested.yield);
  if (adjusted && (!Number.isFinite(output) || output <= 0)) {
    throw new Error("Refined quantity must be greater than zero.");
  }
  if (adjusted && output > amount + 1e-9) {
    throw new Error(`${output} SCU refined is more than the ${amount} SCU put in.`);
  }
  const record: RefineRecord = adjusted
    ? { ...suggested, yield: Math.round((output / amount) * 1e6) / 1e6 }
    : suggested;
  if (!(output > 0)) {
    throw new Error(`${amount} SCU of ${lot.material_name} yields less than 0.01 SCU refined.`);
  }
  if (amount === total) {
    return {
      mode: "convert",
      targetName: target.name,
      targetType: target.type,
      inputQuantity: total,
      quantity: output,
      record,
      adjusted,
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
      !isUnrefinedLot(other) &&
      sameRecord(other, record),
  );
  return {
    mode: "split",
    targetName: target.name,
    targetType: target.type,
    inputQuantity: amount,
    quantity: output,
    record,
    adjusted,
    remaining: roundQty(total - amount),
    mergeIntoId: twin?.id ?? null,
  };
}

export type RefineDone = {
  name: string;
  input: number;
  output: number;
  record: RefineRecord;
  adjusted: boolean;
};

export function refineMessage(done: RefineDone[]): string {
  const input = roundQty(done.reduce((sum, d) => sum + d.input, 0));
  const output = roundQty(done.reduce((sum, d) => sum + d.output, 0));
  const first = done[0].record;
  const uniform = done.every(
    (d) =>
      d.record.refineryLocation === first.refineryLocation &&
      d.record.method === first.method,
  );
  const adjusted = done.some((d) => d.adjusted) ? " (amount adjusted)" : "";
  const where = uniform ? ` at ${first.refineryLocation} (${first.method})` : "";
  if (done.length === 1) {
    return `Refined ${input} SCU of ${done[0].name} into ${output} SCU${where}, ${formatPercent(first.yield)} yield${adjusted}.`;
  }
  return `Refined ${input} SCU across ${done.length} lots into ${output} SCU${where}${adjusted}.`;
}
