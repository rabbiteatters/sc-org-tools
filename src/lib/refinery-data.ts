/*
 * Refinery reference data. EDIT THIS FILE to correct or update the numbers;
 * nothing else in the app hard-codes them.
 *
 * STATUS: UNVERIFIED. The figures were compiled offline from public community
 * tools for game build 4.10.3 (see REFINERY_DATA.sources) and have not been
 * checked against the game. The UI labels them as estimates. Known gaps:
 *  - Per-station ore bonuses are only the top few ores per station that the
 *    sources list (`bonusesPartial`); every other ore is treated as +0%.
 *  - Processing time is taken from a 32 SCU batch and scaled linearly with
 *    quantity, which the game may not do.
 *  - Station bonuses are applied as a multiplier on the method yield
 *    (45% base with +10% bonus = 49.5%); the game may add them instead.
 */

export type Rating = "very low" | "low" | "moderate" | "high" | "very high";

export type RefineMethod = {
  id: string;
  name: string;
  /** Relative characteristics shown in the picker (UEX / Star Citizen wiki). */
  yieldRating: Rating;
  costRating: Rating;
  speedRating: Rating;
  /** Fraction of the unrefined quantity that comes out refined, before station bonuses. */
  baseYield: number;
  /** Processing fee in aUEC per SCU of unrefined input. */
  feePerScu: number;
  /** Processing time in minutes per SCU of input. */
  minutesPerScu: number;
};

export type Refinery = {
  /** Location name as used in the app's location list; also the stored value. */
  name: string;
  system: "Stanton" | "Pyro" | "Nyx";
  /** Extra lowercase names that point at this refinery (station codes). */
  aliases?: string[];
  /** Yield bonus in percent per material (lowercase base name). Partial: see header. */
  bonuses: Record<string, number>;
};

export const REFINERY_DATA = {
  gameVersion: "4.10.3",
  verified: false,
  bonusesPartial: true,
  sources: [
    "https://scminer.rocks/data/refineries (method yield, fee and time for a 32 SCU batch; top station ore bonuses)",
    "https://uverse.space/mining/refineries (Levski and gateway Quantainium bonuses)",
    "https://uexcorp.space/mining/methods and https://starcitizen.tools/Refining (method ratings)",
  ],
  note: "Estimates compiled from community tools, not verified against the game build.",
} as const;

/** Rating labels, ordered from worst to best for the thing they describe. */
export const REFINE_METHODS: RefineMethod[] = [
  {
    id: "dinyx",
    name: "Dinyx Solventation",
    yieldRating: "high",
    costRating: "low",
    speedRating: "very low",
    baseYield: 0.45,
    feePerScu: 80,
    minutesPerScu: 36,
  },
  {
    id: "ferron",
    name: "Ferron Exchange",
    yieldRating: "high",
    costRating: "moderate",
    speedRating: "low",
    baseYield: 0.45,
    feePerScu: 100,
    minutesPerScu: 18,
  },
  {
    id: "pyrometric",
    name: "Pyrometric Chromalysis",
    yieldRating: "high",
    costRating: "high",
    speedRating: "low",
    baseYield: 0.45,
    feePerScu: 112,
    minutesPerScu: 18,
  },
  {
    id: "electrostarolysis",
    name: "Electrostarolysis",
    yieldRating: "moderate",
    costRating: "moderate",
    speedRating: "moderate",
    baseYield: 0.3825,
    feePerScu: 96,
    minutesPerScu: 10,
  },
  {
    id: "thermonatic",
    name: "Thermonatic Deposition",
    yieldRating: "moderate",
    costRating: "low",
    speedRating: "low",
    baseYield: 0.3825,
    feePerScu: 88,
    minutesPerScu: 18,
  },
  {
    id: "gaskin",
    name: "Gaskin Process",
    yieldRating: "moderate",
    costRating: "high",
    speedRating: "high",
    baseYield: 0.3825,
    feePerScu: 104,
    minutesPerScu: 5,
  },
  {
    id: "cormack",
    name: "Cormack Method",
    yieldRating: "low",
    costRating: "moderate",
    speedRating: "high",
    baseYield: 0.315,
    feePerScu: 92,
    minutesPerScu: 5,
  },
  {
    id: "kazen",
    name: "Kazen Winnowing",
    yieldRating: "low",
    costRating: "low",
    speedRating: "moderate",
    baseYield: 0.315,
    feePerScu: 88,
    minutesPerScu: 10,
  },
  {
    id: "xcr",
    name: "XCR Reaction",
    yieldRating: "low",
    costRating: "high",
    speedRating: "very high",
    baseYield: 0.315,
    feePerScu: 120,
    minutesPerScu: 1.5,
  },
];

const ARC_L1 = { quartz: 11, beryl: 7, titanium: 5, quantainium: 3 };
const CRU_L1 = { corundum: 7, beryl: 7, iron: 2, tungsten: 2 };
const MIC_L1 = { agricium: 8, aluminum: 7, copper: 4, corundum: 2 };
const PYRO = { tungsten: 4, laranite: 2, quantainium: 2, borase: 1 };

export const REFINERIES: Refinery[] = [
  { name: "ARC-L1 Wide Forest Station", system: "Stanton", aliases: ["arc-l1"], bonuses: ARC_L1 },
  {
    name: "ARC-L2 Lively Pathway Station",
    system: "Stanton",
    aliases: ["arc-l2"],
    bonuses: { gold: 7, copper: 6, quantainium: 3, titanium: 3 },
  },
  {
    name: "ARC-L4 Faint Glen Station",
    system: "Stanton",
    aliases: ["arc-l4"],
    bonuses: { taranite: 5 },
  },
  { name: "CRU-L1 Ambitious Dream Station", system: "Stanton", aliases: ["cru-l1"], bonuses: CRU_L1 },
  {
    name: "HUR-L1 Green Glade Station",
    system: "Stanton",
    aliases: ["hur-l1"],
    bonuses: { tungsten: 4, quantainium: 2, laranite: 2, borase: 1 },
  },
  {
    name: "HUR-L2 Faithful Dream Station",
    system: "Stanton",
    aliases: ["hur-l2"],
    bonuses: { quantainium: 2, beryl: 1, corundum: 1, gold: 1 },
  },
  { name: "MIC-L1 Shallow Frontier Station", system: "Stanton", aliases: ["mic-l1"], bonuses: MIC_L1 },
  {
    name: "MIC-L2 Long Forest Station",
    system: "Stanton",
    aliases: ["mic-l2"],
    bonuses: { tungsten: 9, bexalite: 9, gold: 9, titanium: 6 },
  },
  {
    name: "MIC-L5 Modern Icarus Station",
    system: "Stanton",
    aliases: ["mic-l5"],
    bonuses: { titanium: 13, bexalite: 12, borase: 9, copper: 9 },
  },
  { name: "Pyro Gateway (Stanton)", system: "Stanton", bonuses: CRU_L1 },
  { name: "Nyx Gateway (Stanton)", system: "Stanton", bonuses: ARC_L1 },
  { name: "Terra Gateway (Stanton)", system: "Stanton", bonuses: MIC_L1 },
  { name: "Ruin Station", system: "Pyro", bonuses: PYRO },
  { name: "Checkmate Station", system: "Pyro", aliases: ["checkmate"], bonuses: PYRO },
  { name: "Orbituary", system: "Pyro", bonuses: PYRO },
  { name: "Nyx Gateway (Pyro)", system: "Pyro", bonuses: PYRO },
  { name: "Stanton Gateway (Pyro)", system: "Pyro", bonuses: PYRO },
  {
    name: "Levski",
    system: "Nyx",
    bonuses: { "pressurized ice": 10, tin: 9, taranite: 8, iron: 8, quantainium: 5 },
  },
  { name: "Pyro Gateway (Nyx)", system: "Nyx", bonuses: { quantainium: 2 } },
  { name: "Stanton Gateway (Nyx)", system: "Nyx", bonuses: { quantainium: 2 } },
];

/** Refinery used when neither the lot's location nor the org base location has one. */
export const FALLBACK_REFINERY = "Levski";

/** Method preselected in the refine dialog. */
export const DEFAULT_METHOD_ID = "dinyx";

/** Names the bonus tables use that differ from the app's material names. */
export const MATERIAL_ALIASES: Record<string, string> = {
  aluminium: "aluminum",
};
