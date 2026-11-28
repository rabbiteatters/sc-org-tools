import fs from "node:fs";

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

const RARITY_BY_BASE = {
  aluminum: "common",
  aluminium: "common",
  bexalite: "common",
  copper: "common",
  hephaestanite: "common",
  ice: "common",
  iron: "common",
  quartz: "common",
  silicon: "common",
  tin: "common",
  agricium: "uncommon",
  aslarite: "uncommon",
  carinite: "uncommon",
  laranite: "uncommon",
  titanium: "uncommon",
  torite: "uncommon",
  tungsten: "uncommon",
  aphorite: "rare",
  beradom: "rare",
  beryl: "rare",
  borase: "rare",
  corundum: "rare",
  dolivine: "rare",
  glacosite: "rare",
  gold: "rare",
  taranite: "rare",
  diamond: "rare",
  feynmaline: "epic",
  hadanite: "epic",
  lindinium: "epic",
  ouratite: "epic",
  riccite: "epic",
  sadaryx: "epic",
  jaclium: "legendary",
  janalite: "legendary",
  quantainium: "legendary",
  saldynium: "legendary",
  savrilium: "legendary",
  stileron: "legendary",
};

function baseName(name) {
  return String(name)
    .trim()
    .replace(/\s*\(\s*(ore|raw|pure)\s*\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

function classifyForm(name, isRaw) {
  const trimmed = String(name).trim();
  const base = baseName(trimmed);
  if (GEM_BASE.has(base)) return "gem";
  if (isRaw) return "raw";
  if (RAW_NAME_RE.test(trimmed)) return "raw";
  if (RAW_ONLY.has(trimmed.toLowerCase())) return "raw";
  return "refined";
}

function classifyRarity(name) {
  return RARITY_BY_BASE[baseName(name)] ?? "unknown";
}

function materialTypeForForm(form, category) {
  const cat = String(category || "").trim();
  const label = form === "raw" ? "Raw" : form === "gem" ? "Gem" : "Refined";
  return cat ? `${label} · ${cat}` : label;
}

const raw = JSON.parse(fs.readFileSync("scripts/uex-sample.json", "utf8"));

const materials = raw.map((m) => {
  const slug = String(m.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const category = m.category || "Commodity";
  const isRaw = !!m.raw;
  const form = classifyForm(m.name, isRaw);
  const rarity = classifyRarity(m.name);
  return {
    id: `${String(m.code || m.name).toLowerCase()}-${form}-${slug}`,
    name: m.name,
    code: m.code || null,
    category,
    isRaw,
    isPure: !!m.pure,
    form,
    rarity,
    materialType: materialTypeForForm(form, category),
  };
});

const header = `/** Static fallback when UEX is unreachable. Snapshot from UEX /commodities (extractable). */
import type { MinableMaterial } from "./minable-types";

export const FALLBACK_MINABLES: MinableMaterial[] = `;

fs.writeFileSync(
  "src/lib/minables-fallback.ts",
  `${header}${JSON.stringify(materials, null, 2)};\n`,
);
console.log(`wrote ${materials.length} fallback minables`);
const counts = { raw: 0, refined: 0, gem: 0 };
for (const m of materials) counts[m.form] += 1;
console.log(`forms:`, counts);
