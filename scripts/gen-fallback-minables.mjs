import fs from "node:fs";

const raw = JSON.parse(fs.readFileSync("scripts/uex-sample.json", "utf8"));

const materials = raw.map((m) => {
  const slug = String(m.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const category = m.category || "Commodity";
  return {
    id: `${String(m.code || m.name).toLowerCase()}-${m.raw ? "raw" : "pure"}-${slug}`,
    name: m.name,
    code: m.code || null,
    category,
    isRaw: !!m.raw,
    isPure: !!m.pure,
    materialType: m.raw ? `${category} ore` : category,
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
