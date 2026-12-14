import { randomUUID } from "node:crypto";
import { sql } from "./db";
import {
  planRefine,
  refineMessage,
  roundQty,
  runIdOf,
  validateRun,
} from "./mining-run";
import type {
  MiningEntry,
  MiningRunInput,
  RefineResult,
  RefineUndo,
} from "./mining-types";

export type {
  MiningEntry,
  MiningLotInput,
  MiningRunInput,
  RefineResult,
  RefineUndo,
} from "./mining-types";
export { MATERIAL_SUGGESTIONS } from "./mining-constants";

const ENTRY_COLUMNS = `id, run_id, material_name, material_type, quantity, ore_quality, quality, source,
            location, session_name, notes, holder_id, shared, mined_at, created_at, updated_at`;

export async function listMiningEntries(): Promise<MiningEntry[]> {
  return sql<MiningEntry>(
    `select ${ENTRY_COLUMNS}
     from mining_entries
     order by mined_at desc, created_at desc, material_name asc`,
  );
}

export async function getMiningEntry(id: string): Promise<MiningEntry | null> {
  const rows = await sql<MiningEntry>(
    `select ${ENTRY_COLUMNS}
     from mining_entries
     where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

async function listRunLots(runId: string): Promise<MiningEntry[]> {
  return sql<MiningEntry>(
    `select ${ENTRY_COLUMNS}
     from mining_entries
     where coalesce(run_id, id) = $1
     order by created_at asc, id asc`,
    [runId],
  );
}

const INSERT_FIELDS = 10;

async function insertLots(
  runId: string,
  data: MiningRunInput,
  lots: MiningRunInput["lots"],
): Promise<void> {
  if (lots.length === 0) return;
  const minedAt = data.minedAt || new Date().toISOString();
  const params: unknown[] = [];
  const values = lots.map((lot, index) => {
    params.push(
      randomUUID(),
      runId,
      lot.materialName,
      lot.materialType ?? null,
      lot.quantity,
      lot.oreQuality,
      data.source ?? "mined",
      data.location ?? null,
      data.sessionName ?? null,
      data.notes ?? null,
    );
    const at = index * (INSERT_FIELDS + 1);
    params.push(minedAt);
    const slots = Array.from({ length: INSERT_FIELDS }, (_, i) => `$${at + i + 1}`);
    return `(${slots.join(", ")}, $${at + INSERT_FIELDS + 1}::timestamptz)`;
  });
  await sql(
    `insert into mining_entries (
       id, run_id, material_name, material_type, quantity, ore_quality, source,
       location, session_name, notes, mined_at
     ) values ${values.join(", ")}`,
    params,
  );
}

/** Saves a run: one row per lot, all sharing a new run_id. */
export async function createMiningRun(
  input: MiningRunInput,
): Promise<MiningEntry[]> {
  const data = validateRun(input);
  const runId = randomUUID();
  await insertLots(runId, data, data.lots);
  return listRunLots(runId);
}

/**
 * Replaces the lots of a run with the submitted ones: lots with an id are
 * updated in place (holder and sharing are kept), new lots are inserted and
 * lots left out are deleted. Returns null when the run does not exist.
 */
export async function updateMiningRun(
  runId: string,
  input: MiningRunInput,
): Promise<MiningEntry[] | null> {
  const data = validateRun(input);
  const existing = await listRunLots(runId);
  if (existing.length === 0) return null;
  const known = new Set(existing.map((lot) => lot.id));
  const kept = new Set<string>();
  const minedAt = data.minedAt || existing[0].mined_at;
  for (const lot of data.lots) {
    if (!lot.id || !known.has(lot.id)) continue;
    kept.add(lot.id);
    await sql(
      `update mining_entries set
         run_id = $2,
         material_name = $3,
         material_type = $4,
         quantity = $5,
         ore_quality = $6,
         source = $7,
         location = $8,
         session_name = $9,
         notes = $10,
         mined_at = $11::timestamptz,
         updated_at = now()
       where id = $1`,
      [
        lot.id,
        runId,
        lot.materialName,
        lot.materialType ?? null,
        lot.quantity,
        lot.oreQuality,
        data.source ?? "mined",
        data.location ?? null,
        data.sessionName ?? null,
        data.notes ?? null,
        minedAt,
      ],
    );
  }
  await insertLots(
    runId,
    { ...data, minedAt },
    data.lots.filter((lot) => !lot.id || !known.has(lot.id)),
  );
  for (const lot of existing) {
    if (!kept.has(lot.id)) {
      await sql(`delete from mining_entries where id = $1`, [lot.id]);
    }
  }
  return listRunLots(runId);
}

export async function deleteMiningRun(runId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from mining_entries where coalesce(run_id, id) = $1 returning id`,
    [runId],
  );
  return rows.length > 0;
}

async function refineOne(
  id: string,
  quantity: number | null,
): Promise<{ undo: RefineUndo; name: string; quantity: number }> {
  const lot = await getMiningEntry(id);
  if (!lot) throw new Error("Entry not found.");
  const siblings = await listRunLots(runIdOf(lot));
  const plan = planRefine(lot, siblings, quantity);
  if (plan.mode === "convert") {
    await sql(
      `update mining_entries set material_name = $2, material_type = $3, updated_at = now()
       where id = $1`,
      [lot.id, plan.targetName, plan.targetType],
    );
    return {
      undo: {
        kind: "convert",
        id: lot.id,
        fromName: lot.material_name,
        fromType: lot.material_type,
      },
      name: plan.targetName,
      quantity: plan.quantity,
    };
  }
  await sql(
    `update mining_entries set quantity = $2, updated_at = now() where id = $1`,
    [lot.id, plan.remaining],
  );
  let targetId = plan.mergeIntoId;
  if (targetId) {
    await sql(
      `update mining_entries set quantity = quantity + $2, updated_at = now() where id = $1`,
      [targetId, plan.quantity],
    );
  } else {
    targetId = randomUUID();
    await sql(
      `insert into mining_entries (
         id, run_id, material_name, material_type, quantity, ore_quality, quality,
         source, location, session_name, notes, holder_id, shared, mined_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::timestamptz)`,
      [
        targetId,
        runIdOf(lot),
        plan.targetName,
        plan.targetType,
        plan.quantity,
        lot.ore_quality,
        lot.quality,
        lot.source,
        lot.location,
        lot.session_name,
        lot.notes,
        lot.holder_id ?? null,
        Boolean(lot.shared),
        lot.mined_at,
      ],
    );
  }
  return {
    undo: { kind: "split", sourceId: lot.id, targetId, quantity: plan.quantity },
    name: plan.targetName,
    quantity: plan.quantity,
  };
}

/**
 * Marks lots refined: a whole lot is renamed to its refined form in place,
 * part of a lot moves to a refined lot of the same entry and quality. Stops at
 * the first failure and still returns what it did, so it can be undone.
 */
export async function refineMiningLots(
  items: { id: string; quantity: number | null }[],
): Promise<RefineResult> {
  if (items.length === 0) {
    return { ok: false, error: "Nothing to refine." };
  }
  const done: { undo: RefineUndo; name: string; quantity: number }[] = [];
  try {
    for (const item of items) done.push(await refineOne(item.id, item.quantity));
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not refine.",
      undo: done.length > 0 ? done.map((d) => d.undo) : undefined,
    };
  }
  return {
    ok: true,
    undo: done.map((d) => d.undo),
    refined: roundQty(done.reduce((sum, d) => sum + d.quantity, 0)),
    message: refineMessage(done),
  };
}

async function undoOne(undo: RefineUndo): Promise<void> {
  if (undo.kind === "convert") {
    const rows = await sql<{ id: string }>(
      `update mining_entries set material_name = $2, material_type = $3, updated_at = now()
       where id = $1 returning id`,
      [undo.id, undo.fromName, undo.fromType],
    );
    if (rows.length === 0) throw new Error("The refined lot no longer exists.");
    return;
  }
  const [source, target] = await Promise.all([
    getMiningEntry(undo.sourceId),
    getMiningEntry(undo.targetId),
  ]);
  if (!source || !target || target.quantity < undo.quantity - 1e-6) {
    throw new Error("The lots changed since refining, so it cannot be undone.");
  }
  await sql(
    `update mining_entries set quantity = quantity + $2, updated_at = now() where id = $1`,
    [source.id, undo.quantity],
  );
  const left = roundQty(target.quantity - undo.quantity);
  if (left <= 0) {
    await sql(`delete from mining_entries where id = $1`, [target.id]);
  } else {
    await sql(
      `update mining_entries set quantity = $2, updated_at = now() where id = $1`,
      [target.id, left],
    );
  }
}

/** Puts back what refineMiningLots did, newest change first. */
export async function undoRefineMiningLots(
  undo: RefineUndo[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    for (const step of [...undo].reverse()) await undoOne(step);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not undo.",
    };
  }
}
