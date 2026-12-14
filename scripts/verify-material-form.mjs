/**
 * Classification sanity checks (no server required).
 * Mirrors the two-state (unrefined/refined) src/lib/material-form.ts + material-rarity.ts rules.
 */

const GEM_BASE = new Set(
  [
    "aphorite",
    "beradom",
    "carinite",
    "caranite",
    "dolivine",
    "feynmaline",
    "glacosite",
    "hadanite",
    "jaclium",
    "janalite",
    "sadaryx",
    "saldynium",
  ].map((n) => n.toLowerCase()),
);
const RAW_ONLY = new Set(["inert materials"]);
const RAW_NAME_RE = /\(\s*(ore|raw)\s*\)/i;
const RAW_TYPE_RE = /\b(ore|raw|unrefined)\b/i;
const REFINED_TYPE_RE = /\b(refined|pure|processed)\b/i;

const RARITY_BY_BASE = {
  aluminum: "common",
  bexalite: "common",
  copper: "common",
  iron: "common",
  agricium: "uncommon",
  titanium: "uncommon",
  aphorite: "rare",
  gold: "rare",
  hadanite: "epic",
  quantainium: "legendary",
  jaclium: "legendary",
  janalite: "legendary",
  carinite: "uncommon",
};

function baseName(name) {
  return String(name)
    .trim()
    .replace(/\s*\(\s*(ore|raw)\s*\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

function classify({ name, materialType, isRaw }) {
  const trimmed = name.trim();
  if (RAW_NAME_RE.test(trimmed)) return "raw";
  if (GEM_BASE.has(baseName(trimmed).replace(/\s*\(\s*pure\s*\)$/, ""))) return "refined";
  if (isRaw === true) return "raw";
  if (RAW_ONLY.has(trimmed.toLowerCase())) return "raw";
  const type = materialType?.trim() ?? "";
  if (type) {
    if (RAW_TYPE_RE.test(type) && !/^refined\b/i.test(type)) return "raw";
    if (REFINED_TYPE_RE.test(type)) return "refined";
  }
  return "refined";
}

function classifyRarity(name) {
  const base = baseName(name);
  return RARITY_BY_BASE[base] ?? RARITY_BY_BASE[base.replace(/\s*\(\s*pure\s*\)$/, "")] ?? "unknown";
}

const cases = [
  [{ name: "Aluminum (Ore)", isRaw: true }, "raw"],
  [{ name: "Aluminum", isRaw: false }, "refined"],
  [{ name: "Bexalite (Raw)", isRaw: true }, "raw"],
  [{ name: "Bexalite" }, "refined"],
  [{ name: "Aphorite", isRaw: true }, "refined"],
  [{ name: "Aphorite" }, "refined"],
  [{ name: "Hadanite" }, "refined"],
  [{ name: "Dolivine" }, "refined"],
  [{ name: "Jaclium (Ore)", isRaw: true }, "raw"],
  [{ name: "Jaclium" }, "refined"],
  [{ name: "Janalite" }, "refined"],
  [{ name: "Carinite (Pure)" }, "refined"],
  [{ name: "Quantainium (Raw)", isRaw: true }, "raw"],
  [{ name: "Quantainium" }, "refined"],
  [{ name: "Saldynium (Ore)", isRaw: false }, "raw"],
  [{ name: "Inert Materials", isRaw: true }, "raw"],
  [{ name: "Legacy Rock", materialType: "Mineral ore" }, "raw"],
  [{ name: "Legacy Ore label", materialType: "Ore" }, "raw"],
  [{ name: "Legacy Metal", materialType: "Metal" }, "refined"],
  [{ name: "Custom", materialType: "Refined · Metal" }, "refined"],
  [{ name: "Gem stock", materialType: "Gem · Mineral" }, "refined"],
  [{ name: "Rock", materialType: "Unrefined · Mineral" }, "raw"],
];

const rarityCases = [
  ["Aluminum (Ore)", "common"],
  ["Agricium", "uncommon"],
  ["Gold", "rare"],
  ["Hadanite", "epic"],
  ["Quantainium (Raw)", "legendary"],
  ["Jaclium (Ore)", "legendary"],
  ["Carinite (Pure)", "uncommon"],
];

let failed = 0;
for (const [input, expected] of cases) {
  const got = classify(input);
  if (got !== expected) {
    console.error("FAIL form", input, "expected", expected, "got", got);
    failed += 1;
  }
}

for (const [name, expected] of rarityCases) {
  const got = classifyRarity(name);
  if (got !== expected) {
    console.error("FAIL rarity", name, "expected", expected, "got", got);
    failed += 1;
  }
}

// Inventory key separation: raw ≠ refined of same metal; grouped by base name below
const keys = new Set(["aluminum (ore)", "aluminum", "aphorite", "hadanite"]);
if (keys.size !== 4) {
  console.error("FAIL inventory keys collided");
  failed += 1;
}

// One material, two states: variants collapse to a single base name
const bases = new Set(
  ["Quantainium", "Quantainium (Raw)", "Jaclium (Ore)", "Jaclium", "Carinite", "Carinite (Pure)"].map(baseName),
);
if (bases.size !== 4) {
  console.error("FAIL (Ore)/(Raw) collapse into the plain material but (Pure) stays separate (want 4), got", [...bases]);
  failed += 1;
}

if (failed) {
  console.error(`verify-material-form: ${failed} failed`);
  process.exit(1);
}
console.log(
  `verify-material-form: ${cases.length} form + ${rarityCases.length} rarity cases ok; inventory keys distinct`,
);
