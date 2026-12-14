/*
 * Refinery reference data. EDIT THIS FILE to correct or update the numbers;
 * nothing else in the app hard-codes them.
 *
 * STATUS: UNVERIFIED. The figures were compiled offline from public community
 * tools for game build 4.10.3 (see REFINERY_DATA.sources) and have not been
 * checked against the game. The UI labels them as estimates. Known gaps:
 *  - Station bonuses are NOT in this file: they come from the UEX
 *    refineries_yields feed (live, with the bundled snapshot in
 *    refinery-bonuses-snapshot.json as the offline fallback). Materials a
 *    station does not list count as +0%.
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
};

export const REFINERY_DATA = {
  gameVersion: "4.10.3",
  verified: false,
  bonusesSource: "https://api.uexcorp.uk/2.0/refineries_yields",
  sources: [
    "https://scminer.rocks/data/refineries (method yield, fee and time for a 32 SCU batch)",
    "https://uexcorp.space/mining/methods and https://starcitizen.tools/Refining (method ratings)",
    "https://api.uexcorp.uk/2.0/refineries_yields (station yield bonuses)",
  ],
  note: "Method yield, fee and time are estimates compiled from community tools, not verified against the game build. Station bonuses come from UEX.",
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

export const REFINERIES: Refinery[] = [
  { name: "ARC-L1 Wide Forest Station", system: "Stanton", aliases: ["arc-l1"] },
  { name: "ARC-L2 Lively Pathway Station", system: "Stanton", aliases: ["arc-l2"] },
  { name: "ARC-L4 Faint Glen Station", system: "Stanton", aliases: ["arc-l4"] },
  { name: "CRU-L1 Ambitious Dream Station", system: "Stanton", aliases: ["cru-l1"] },
  { name: "HUR-L1 Green Glade Station", system: "Stanton", aliases: ["hur-l1"] },
  { name: "HUR-L2 Faithful Dream Station", system: "Stanton", aliases: ["hur-l2"] },
  { name: "MIC-L1 Shallow Frontier Station", system: "Stanton", aliases: ["mic-l1"] },
  { name: "MIC-L2 Long Forest Station", system: "Stanton", aliases: ["mic-l2"] },
  { name: "MIC-L5 Modern Icarus Station", system: "Stanton", aliases: ["mic-l5"] },
  { name: "Pyro Gateway (Stanton)", system: "Stanton" },
  { name: "Nyx Gateway (Stanton)", system: "Stanton" },
  { name: "Terra Gateway (Stanton)", system: "Stanton" },
  { name: "Ruin Station", system: "Pyro" },
  { name: "Checkmate Station", system: "Pyro", aliases: ["checkmate"] },
  { name: "Orbituary", system: "Pyro" },
  { name: "Nyx Gateway (Pyro)", system: "Pyro" },
  { name: "Stanton Gateway (Pyro)", system: "Pyro" },
  { name: "Levski", system: "Nyx" },
  { name: "Pyro Gateway (Nyx)", system: "Nyx" },
  { name: "Stanton Gateway (Nyx)", system: "Nyx" },
];

/** Refinery used when neither the lot's location nor the org base location has one. */
export const FALLBACK_REFINERY = "Levski";

/** Method preselected in the refine dialog. */
export const DEFAULT_METHOD_ID = "dinyx";

/** Names the bonus tables use that differ from the app's material names. */
export const MATERIAL_ALIASES: Record<string, string> = {
  aluminium: "aluminum",
};
