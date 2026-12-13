import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const files = (await readdir("migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const file of files) {
  await db.exec(await readFile(`migrations/${file}`, "utf8"));
}

async function sql(text, params = []) {
  return (await db.query(text, params)).rows;
}

const id = randomUUID();
await sql(
  `insert into mining_entries (
     id, material_name, material_type, quantity, ore_quality,
     location, session_name, notes, mined_at
   ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)`,
  [
    id,
    "Quantanium",
    "volatile",
    8.5,
    921,
    "Lyria",
    "smoke-test",
    "PGlite path check",
    new Date().toISOString(),
  ],
);

const listed = await sql(
  `select material_name, quantity, ore_quality from mining_entries where id = $1`,
  [id],
);
const summary = await sql(
  `select material_name, sum(quantity)::float as total_quantity, avg(ore_quality)::float as avg_quality
   from mining_entries group by material_name`,
);
await sql(`update mining_entries set quantity = 9.1, updated_at = now() where id = $1`, [
  id,
]);
const updated = await sql(`select quantity from mining_entries where id = $1`, [id]);
await sql(`delete from mining_entries where id = $1`, [id]);
const remaining = await sql(`select count(*)::int as c from mining_entries`);

console.log(
  JSON.stringify(
    {
      inserted: listed[0],
      summary: summary[0],
      updatedQuantity: updated[0].quantity,
      remaining: remaining[0].c,
      ok:
        listed[0]?.material_name === "Quantanium" &&
        updated[0]?.quantity === 9.1 &&
        remaining[0]?.c === 0,
    },
    null,
    2,
  ),
);
