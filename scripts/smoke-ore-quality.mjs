/**
 * Checks the ore quality model against the bundled snapshot, plus the 007
 * migration (legacy purity % rows stay readable, new rows use ore_quality).
 * Usage: node scripts/smoke-ore-quality.mjs
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { FALLBACK_ORE_QUALITY } from "../src/lib/ore-quality-fallback.ts";
import {
  QUALITY_BANDS,
  bandForQuality,
  findOre,
  isValidOreValues,
  matchOreQuality,
  oreKey,
} from "../src/lib/ore-quality-types.ts";

assert.equal(QUALITY_BANDS.length, 8);
for (const [index, band] of QUALITY_BANDS.entries()) {
  assert.equal(band.band, index + 1);
  if (index > 0) assert.equal(band.min, QUALITY_BANDS[index - 1].max + 1);
}
assert.equal(QUALITY_BANDS[0].min, 0);
assert.equal(QUALITY_BANDS[7].max, 1000);

assert.equal(bandForQuality(0).band, 1);
assert.equal(bandForQuality(399).band, 1);
assert.equal(bandForQuality(400).band, 2);
assert.equal(bandForQuality(998).band, 7);
assert.equal(bandForQuality(999).band, 8);
assert.equal(bandForQuality(1000).band, 8);

for (const ore of FALLBACK_ORE_QUALITY) {
  assert.ok(isValidOreValues(ore.values), `${ore.name} table invalid`);
  for (const [index, value] of ore.values.entries()) {
    assert.equal(
      bandForQuality(value).band,
      index + 1,
      `${ore.name} band ${index + 1} value ${value} falls in another band`,
    );
  }
}

assert.equal(oreKey("Iron (Ore)"), "iron");
assert.equal(oreKey("Aluminium"), "aluminum");
assert.equal(oreKey("Ice (Raw)"), "ice");
assert.equal(oreKey("Carinite (Pure)"), "carinite");

const iron = findOre(FALLBACK_ORE_QUALITY, "Iron (Ore)");
const gold = findOre(FALLBACK_ORE_QUALITY, "Gold");
assert.deepEqual(iron?.values, [325, 521, 664, 710, 874, 907, 970, 1000]);
assert.deepEqual(gold?.values, [264, 553, 644, 786, 864, 916, 959, 1000]);
assert.equal(findOre(FALLBACK_ORE_QUALITY, "Diamond (Raw)"), null);

const exact = matchOreQuality(710, iron);
assert.equal(exact.band.band, 4);
assert.equal(exact.oreValue, 710);
assert.ok(exact.exact);
const off = matchOreQuality(750, iron);
assert.equal(off.band.band, 4);
assert.equal(off.oreValue, 710);
assert.ok(!off.exact);
assert.equal(matchOreQuality(750, gold).oreValue, 786);
assert.equal(matchOreQuality(750, null).oreValue, null);

const db = new PGlite();
const files = (await readdir("migrations")).filter((f) => f.endsWith(".sql")).sort();
const legacyFiles = files.filter((f) => f < "007");
for (const file of legacyFiles) {
  await db.exec(await readFile(`migrations/${file}`, "utf8"));
}
await db.query(
  `insert into mining_entries (id, material_name, quantity, quality) values ('legacy-1', 'Iron (Ore)', 4, 87.4)`,
);
for (const file of files.filter((f) => f >= "007")) {
  await db.exec(await readFile(`migrations/${file}`, "utf8"));
}
for (const file of files.filter((f) => f >= "007")) {
  await db.exec(await readFile(`migrations/${file}`, "utf8"));
}
await db.query(
  `insert into mining_entries (id, material_name, quantity, ore_quality) values ('new-1', 'Iron (Ore)', 2, 710)`,
);
const rows = (
  await db.query(
    `select id, quality, ore_quality from mining_entries order by id`,
  )
).rows;
assert.deepEqual(rows[0], { id: "legacy-1", quality: 87.4, ore_quality: null });
assert.deepEqual(rows[1], { id: "new-1", quality: null, ore_quality: 710 });
await assert.rejects(
  db.query(
    `insert into mining_entries (id, material_name, quantity, ore_quality) values ('bad', 'Iron', 1, 1001)`,
  ),
);

console.log(
  `smoke-ore-quality: ok (${FALLBACK_ORE_QUALITY.length} ores, migration 007 idempotent, legacy rows preserved)`,
);
