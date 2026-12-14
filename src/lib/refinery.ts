import { SNAPSHOT_BONUSES, type RefineryBonuses } from "./refinery-bonuses";
import { baseMaterialName, withoutPure } from "./material-form";
import {
  DEFAULT_METHOD_ID,
  FALLBACK_REFINERY,
  MATERIAL_ALIASES,
  REFINE_METHODS,
  REFINERIES,
  type RefineMethod,
  type Refinery,
} from "./refinery-data";

export { DEFAULT_METHOD_ID, FALLBACK_REFINERY, REFINE_METHODS, REFINERIES };
export type { RefineMethod, Refinery };

export function findMethod(nameOrId: string | null | undefined): RefineMethod | null {
  const key = (nameOrId ?? "").trim().toLowerCase();
  if (!key) return null;
  return (
    REFINE_METHODS.find(
      (method) => method.id === key || method.name.toLowerCase() === key,
    ) ?? null
  );
}

export function defaultMethod(): RefineMethod {
  return findMethod(DEFAULT_METHOD_ID) ?? REFINE_METHODS[0];
}

/** Refinery for a location name or station code, or null when it has none. */
export function findRefinery(location: string | null | undefined): Refinery | null {
  const key = (location ?? "").trim().toLowerCase();
  if (!key) return null;
  return (
    REFINERIES.find(
      (refinery) =>
        refinery.name.toLowerCase() === key ||
        refinery.aliases?.some((alias) => alias === key) ||
        key.startsWith(`${refinery.name.toLowerCase()} `),
    ) ?? null
  );
}

export type DefaultRefinery = {
  refinery: Refinery;
  /** Why this one: the lot's own location, the org base, or the built-in fallback. */
  reason: "storage" | "base" | "fallback";
};

/**
 * The lot's storage location if it has a refinery; otherwise the org base
 * location (when one is set and has a refinery); otherwise Levski.
 */
export function defaultRefinery(
  lotLocation: string | null | undefined,
  baseLocation: string | null | undefined,
): DefaultRefinery {
  const own = findRefinery(lotLocation);
  if (own) return { refinery: own, reason: "storage" };
  const base = findRefinery(baseLocation);
  if (base) return { refinery: base, reason: "base" };
  return {
    refinery: findRefinery(FALLBACK_REFINERY) ?? REFINERIES[0],
    reason: "fallback",
  };
}

export function defaultRefineryNote(reason: DefaultRefinery["reason"]): string {
  if (reason === "storage") return "the lot's location has a refinery";
  if (reason === "base") return "org base location";
  return `no base location set, so ${FALLBACK_REFINERY}`;
}

function bonusKey(materialName: string): string {
  const key = withoutPure(baseMaterialName(materialName)).toLowerCase();
  return MATERIAL_ALIASES[key] ?? key;
}

export type YieldBreakdown = {
  base: number;
  /** Station bonus for this material in percent (0 when the tables have none). */
  bonusPercent: number;
  /** Fraction of the input that comes out refined. */
  fraction: number;
};

export function refineYield(
  method: RefineMethod,
  refinery: Refinery,
  materialName: string,
  bonuses: RefineryBonuses = SNAPSHOT_BONUSES,
): YieldBreakdown {
  const bonusPercent = bonuses[refinery.name]?.[bonusKey(materialName)] ?? 0;
  const fraction = Math.round(method.baseYield * (1 + bonusPercent / 100) * 1e6) / 1e6;
  return { base: method.baseYield, bonusPercent, fraction };
}

/** Refined quantity for an input, to the nearest 0.01 SCU. */
export function refinedQuantity(input: number, fraction: number): number {
  return Math.round(input * fraction * 100) / 100;
}

export type RefineEstimate = YieldBreakdown & {
  input: number;
  output: number;
  /** Processing fee in aUEC. */
  fee: number;
  minutes: number;
  /** Refined quantity times the refined sell price; null without a price. */
  value: number | null;
};

export function estimateRefine(args: {
  materialName: string;
  quantity: number;
  method: RefineMethod;
  refinery: Refinery;
  /** aUEC per SCU of the refined material, when known. */
  price?: number | null;
  /** UEX station bonuses; the bundled snapshot when omitted. */
  bonuses?: RefineryBonuses;
}): RefineEstimate {
  const breakdown = refineYield(args.method, args.refinery, args.materialName, args.bonuses);
  const output = refinedQuantity(args.quantity, breakdown.fraction);
  const price = args.price != null && args.price > 0 ? args.price : null;
  return {
    ...breakdown,
    input: args.quantity,
    output,
    fee: Math.round(args.quantity * args.method.feePerScu),
    minutes: Math.round(args.quantity * args.method.minutesPerScu),
    value: price != null ? Math.round(output * price) : null,
  };
}

export function formatPercent(fraction: number): string {
  const percent = Math.round(fraction * 10_000) / 100;
  return `${percent}%`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return "under a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

export function formatAuec(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} aUEC`;
}

/** Items the Refine action receives; location and method are always explicit. */
export type RefineChoice = { refineryLocation: string; method: string };

export type RefineRecord = {
  refineryLocation: string;
  method: string;
  /** Yield fraction applied (method base plus station bonus). */
  yield: number;
};

/** Checks the chosen refinery and method and works out the yield to store. */
export function resolveRefineRecord(
  choice: RefineChoice,
  materialName: string,
  bonuses?: RefineryBonuses,
): RefineRecord {
  const refinery = findRefinery(choice.refineryLocation);
  if (!refinery) {
    throw new Error(`${choice.refineryLocation || "That location"} has no refinery.`);
  }
  const method = findMethod(choice.method);
  if (!method) throw new Error(`Unknown refining method ${choice.method || ""}.`.trim());
  return {
    refineryLocation: refinery.name,
    method: method.name,
    yield: refineYield(method, refinery, materialName, bonuses).fraction,
  };
}
