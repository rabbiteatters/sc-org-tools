import { randomUUID } from "node:crypto";
import { sql } from "./db";
import {
  isUnrefinedLot,
  planRefine,
  refineMessage,
  roundQty,
  runIdOf,
  validateRun,
  type RefineDone,
} from "./mining-run";
import type {
  MiningEntry,
  MiningRunInput,
  RefineItem,
  RefineResult,
  RefineUndo,
} from "./mining-types";
import { resolveRefineRecord } from "./refinery";
import { getRefineryBonuses } from "./refinery-bonuses-live";
import type { RefineryBonuses } from "./refinery-bonuses";
import { currentVisibilityContext, visibilityWhere } from "./auth/visibility";

export type {
  MiningEntry,
  MiningLotInput,
  MiningRunInput,
  RefineItem,
  RefineResult,
  RefineUndo,
} from "./mining-types";
export { MATERIAL_SUGGESTIONS } from "./mining-constants";

const ENTRY_COLUMNS = `id, run_id, material_name, material_type, quantity, ore_quality, quality, source,
            location, session_name, notes, holder_id, shared, owner_discord_id, visibility,
            shared_org_sids, mined_at, created_at, updated_at,
            refinery_location, refine_method, refine_yield, refined_input_quantity, refined_at`;

export async function listMiningEntries(): Promise<MiningEntry[]> {
  const ctx = await currentVisibilityContext();
  const filter = visibilityWhere("mining_entries", {
    discordId: ctx.discordId,
    orgSids: ctx.orgSids,
  });
  return sql<MiningEntry>(
    `select ${ENTRY_COLUMNS}
     from mining_entries
     where ${filter.clause}
     order by mined_at desc, created_at desc, material_name asc`,
    filter.params,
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

const INSERT_FIELDS = 13;

async function insertLots(
  runId: string,
  data: MiningRunInput,
  lots: MiningRunInput["lots"],
): Promise<void> {
  if (lots.length === 0) return;
  const minedAt = data.minedAt || new Date().toISOString();
  const visibility = data.visibility === "shared" ? "shared" : "private";
  const sharedOrgSids = visibility === "shared" ? (data.sharedOrgSids ?? []) : [];
  const ownerDiscordId = data.ownerDiscordId ?? null;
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
      ownerDiscordId,
      visibility,
      sharedOrgSids,
    );
    const at = index * (INSERT_FIELDS + 1);
    params.push(minedAt);
    const slots = Array.from({ length: INSERT_FIELDS }, (_, i) => `$${at + i + 1}`);
    return `(${slots.join(", ")}, $${at + INSERT_FIELDS + 1}::timestamptz)`;
  });
  await sql(
    `insert into mining_entries (
       id, run_id, material_name, material_type, quantity, ore_quality, source,
       location, session_name, notes, owner_discord_id, visibility, shared_org_sids, mined_at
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
    const visibility = data.visibility === "shared" ? "shared" : data.visibility === "private" ? "private" : null;
    const sharedOrgSids =
      visibility === "shared" ? (data.sharedOrgSids ?? []) : visibility === "private" ? [] : null;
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
         visibility = coalesce($13, visibility),
         shared_org_sids = coalesce($14, shared_org_sids),
         refinery_location = case when $12 then null else refinery_location end,
         refine_method = case when $12 then null else refine_method end,
         refine_yield = case when $12 then null else refine_yield end,
         refined_input_quantity = case when $12 then null else refined_input_quantity end,
         refined_at = case when $12 then null else refined_at end,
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
        isUnrefinedLot({
          material_name: lot.materialName,
          material_type: lot.materialType ?? null,
        }),
        visibility,
        sharedOrgSids,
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
  item: RefineItem,
  bonuses: RefineryBonuses,
): Promise<{ undo: RefineUndo; done: RefineDone }> {
  const lot = await getMiningEntry(item.id);
  if (!lot) throw new Error("Entry not found.");
  const suggested = resolveRefineRecord(item, lot.material_name, bonuses);
  const siblings = await listRunLots(runIdOf(lot));
  const plan = planRefine(lot, siblings, item.quantity, suggested, item.output);
  const record = plan.record;
  const done: RefineDone = {
    name: plan.targetName,
    input: plan.inputQuantity,
    output: plan.quantity,
    record,
    adjusted: plan.adjusted,
  };
  if (plan.mode === "convert") {
    await sql(
      `update mining_entries set
         material_name = $2, material_type = $3, quantity = $4,
         refinery_location = $5, refine_method = $6, refine_yield = $7,
         refined_input_quantity = $8, refined_at = now(), updated_at = now()
       where id = $1`,
      [
        lot.id,
        plan.targetName,
        plan.targetType,
        plan.quantity,
        record.refineryLocation,
        record.method,
        record.yield,
        plan.inputQuantity,
      ],
    );
    return {
      undo: {
        kind: "convert",
        id: lot.id,
        fromName: lot.material_name,
        fromType: lot.material_type,
        fromQuantity: plan.inputQuantity,
      },
      done,
    };
  }
  await sql(
    `update mining_entries set quantity = $2, updated_at = now() where id = $1`,
    [lot.id, plan.remaining],
  );
  let targetId = plan.mergeIntoId;
  if (targetId) {
    await sql(
      `update mining_entries set
         quantity = quantity + $2,
         refined_input_quantity = coalesce(refined_input_quantity, 0) + $3,
         updated_at = now()
       where id = $1`,
      [targetId, plan.quantity, plan.inputQuantity],
    );
  } else {
    targetId = randomUUID();
    await sql(
      `insert into mining_entries (
         id, run_id, material_name, material_type, quantity, ore_quality, quality,
         source, location, session_name, notes, holder_id, shared, mined_at,
         refinery_location, refine_method, refine_yield, refined_input_quantity, refined_at
       ) values (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::timestamptz,
         $15, $16, $17, $18, now()
       )`,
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
        record.refineryLocation,
        record.method,
        record.yield,
        plan.inputQuantity,
      ],
    );
  }
  return {
    undo: {
      kind: "split",
      sourceId: lot.id,
      targetId,
      quantity: plan.quantity,
      inputQuantity: plan.inputQuantity,
    },
    done,
  };
}

/**
 * Marks lots refined at a refinery with a method: the refined quantity is the
 * input times the yield. A whole lot is renamed in place, part of a lot moves
 * to a refined lot of the same entry and quality. Stops at the first failure
 * and still returns what it did, so it can be undone.
 */
export async function refineMiningLots(items: RefineItem[]): Promise<RefineResult> {
  if (items.length === 0) {
    return { ok: false, error: "Nothing to refine." };
  }
  const steps: { undo: RefineUndo; done: RefineDone }[] = [];
  try {
    const bonuses = await getRefineryBonuses();
    for (const item of items) steps.push(await refineOne(item, bonuses));
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not refine.",
      undo: steps.length > 0 ? steps.map((step) => step.undo) : undefined,
    };
  }
  return {
    ok: true,
    undo: steps.map((step) => step.undo),
    refined: roundQty(steps.reduce((sum, step) => sum + step.done.output, 0)),
    message: refineMessage(steps.map((step) => step.done)),
  };
}

const CLEAR_REFINE_SQL = `refinery_location = null, refine_method = null, refine_yield = null,
         refined_input_quantity = null, refined_at = null`;

async function undoOne(undo: RefineUndo): Promise<void> {
  if (undo.kind === "convert") {
    const rows = await sql<{ id: string }>(
      `update mining_entries set material_name = $2, material_type = $3, quantity = $4,
         ${CLEAR_REFINE_SQL}, updated_at = now()
       where id = $1 returning id`,
      [undo.id, undo.fromName, undo.fromType, undo.fromQuantity],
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
    [source.id, undo.inputQuantity],
  );
  const left = roundQty(target.quantity - undo.quantity);
  if (left <= 0) {
    await sql(`delete from mining_entries where id = $1`, [target.id]);
  } else {
    await sql(
      `update mining_entries set quantity = $2,
         refined_input_quantity = greatest(coalesce(refined_input_quantity, 0) - $3, 0),
         updated_at = now()
       where id = $1`,
      [target.id, left, undo.inputQuantity],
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
