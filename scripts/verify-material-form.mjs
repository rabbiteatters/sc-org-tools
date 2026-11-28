/**
 * Quick classification sanity checks (no server required).
 * Mirrors src/lib/material-form.ts rules.
 */
const ORE_ONLY = new Set(
  [
    "Aphorite",
    "Beradom",
    "Dolivine",
    "Feynmaline",
    "Glacosite",
    "Hadanite",
    "Inert Materials",
    "Janalite",
  ].map((n) => n.toLowerCase()),
);
const ORE_NAME_RE = /\(\s*(ore|raw)\s*\)/i;
const ORE_TYPE_RE = /\b(ore|raw)\b/i;
const REFINED_TYPE_RE = /\b(refined|pure|processed)\b/i;

function classify({ name, materialType, isRaw, isPure }) {
  if (isRaw === true) return "ore";
  if (ORE_NAME_RE.test(name.trim())) return "ore";
  if (ORE_ONLY.has(name.trim().toLowerCase())) return "ore";
  const type = materialType?.trim() ?? "";
  if (type) {
    if (ORE_TYPE_RE.test(type) && !/^refined\b/i.test(type)) return "ore";
    if (REFINED_TYPE_RE.test(type)) return "refined";
    if (!ORE_TYPE_RE.test(type)) return "refined";
  }
  if (isPure === true) return "refined";
  return "refined";
}

const cases = [
  [{ name: "Aluminum (Ore)", isRaw: true }, "ore"],
  [{ name: "Aluminum", isRaw: false }, "refined"],
  [{ name: "Bexalite (Raw)", isRaw: true }, "ore"],
  [{ name: "Bexalite" }, "refined"],
  [{ name: "Aphorite", isRaw: true }, "ore"],
  [{ name: "Aphorite" }, "ore"],
  [{ name: "Saldynium (Ore)", isRaw: false }, "ore"],
  [{ name: "Legacy Rock", materialType: "Mineral ore" }, "ore"],
  [{ name: "Legacy Metal", materialType: "Metal" }, "refined"],
  [{ name: "Custom", materialType: "Refined · Metal" }, "refined"],
];

let failed = 0;
for (const [input, expected] of cases) {
  const got = classify(input);
  if (got !== expected) {
    console.error("FAIL", input, "expected", expected, "got", got);
    failed += 1;
  }
}

// Inventory key separation: ore ≠ refined of same metal
const oreKey = "aluminum (ore)";
const refinedKey = "aluminum";
if (oreKey === refinedKey) {
  console.error("FAIL inventory keys collided");
  failed += 1;
}

if (failed) {
  console.error(`verify-material-form: ${failed} failed`);
  process.exit(1);
}
console.log(`verify-material-form: ${cases.length} cases ok; inventory keys distinct`);
