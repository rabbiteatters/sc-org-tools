import fs from "node:fs";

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

function classifyForm(name, isRaw) {
  if (isRaw) return "ore";
  if (ORE_NAME_RE.test(name)) return "ore";
  if (ORE_ONLY.has(String(name).trim().toLowerCase())) return "ore";
  return "refined";
}

function materialTypeForForm(form, category) {
  const cat = String(category || "").trim();
  const label = form === "ore" ? "Ore" : "Refined";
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
  return {
    id: `${String(m.code || m.name).toLowerCase()}-${form}-${slug}`,
    name: m.name,
    code: m.code || null,
    category,
    isRaw,
    isPure: !!m.pure,
    form,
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
