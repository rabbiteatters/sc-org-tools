import { randomUUID } from "node:crypto";
import { sql } from "./db";
import type {
  Crewmate,
  CrewmateInput,
  CrewmateReputation,
  ReputationInput,
  ReputationQuery,
} from "./faction-types";
export { standingForValue } from "./rep-standing";

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function validateCrewmate(input: CrewmateInput): CrewmateInput {
  const name = input.name.trim();
  if (!name) throw new Error("Crewmate name is required.");
  return {
    name,
    callsign: cleanOptional(input.callsign) ?? undefined,
    notes: cleanOptional(input.notes) ?? undefined,
  };
}

function validateReputation(input: ReputationInput): ReputationInput {
  const crewmateId = input.crewmateId.trim();
  const factionId = input.factionId.trim();
  const factionName = input.factionName.trim();
  if (!crewmateId) throw new Error("Crewmate is required.");
  if (!factionId) throw new Error("Faction is required.");
  if (!factionName) throw new Error("Faction name is required.");
  if (!Number.isFinite(input.repValue)) {
    throw new Error("Reputation value must be a number.");
  }
  return {
    crewmateId,
    factionId,
    factionName,
    repValue: input.repValue,
    standingLabel: cleanOptional(input.standingLabel) ?? undefined,
    notes: cleanOptional(input.notes) ?? undefined,
  };
}

export async function listCrewmates(): Promise<Crewmate[]> {
  return sql<Crewmate>(
    `select id, name, callsign, notes, created_at, updated_at
     from crewmates
     order by lower(name) asc`,
  );
}

export async function createCrewmate(input: CrewmateInput): Promise<Crewmate> {
  const data = validateCrewmate(input);
  const existing = await sql<{ id: string }>(
    `select id from crewmates where lower(name) = lower($1) limit 1`,
    [data.name],
  );
  if (existing[0]) {
    throw new Error(`Crewmate "${data.name}" already exists.`);
  }
  const id = randomUUID();
  const rows = await sql<Crewmate>(
    `insert into crewmates (id, name, callsign, notes)
     values ($1, $2, $3, $4)
     returning id, name, callsign, notes, created_at, updated_at`,
    [id, data.name, data.callsign ?? null, data.notes ?? null],
  );
  return rows[0];
}

export async function updateCrewmate(
  id: string,
  input: CrewmateInput,
): Promise<Crewmate | null> {
  const data = validateCrewmate(input);
  const clash = await sql<{ id: string }>(
    `select id from crewmates where lower(name) = lower($1) and id <> $2 limit 1`,
    [data.name, id],
  );
  if (clash[0]) {
    throw new Error(`Crewmate "${data.name}" already exists.`);
  }
  const rows = await sql<Crewmate>(
    `update crewmates
     set name = $2,
         callsign = $3,
         notes = $4,
         updated_at = now()
     where id = $1
     returning id, name, callsign, notes, created_at, updated_at`,
    [id, data.name, data.callsign ?? null, data.notes ?? null],
  );
  return rows[0] ?? null;
}

export async function deleteCrewmate(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from crewmates where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}

export async function listReputations(): Promise<CrewmateReputation[]> {
  return sql<CrewmateReputation>(
    `select r.id, r.crewmate_id, r.faction_id, r.faction_name, r.rep_value,
            r.standing_label, r.notes, r.updated_at, r.created_at,
            c.name as crewmate_name, c.callsign as crewmate_callsign
     from crewmate_reputations r
     join crewmates c on c.id = r.crewmate_id
     order by lower(c.name) asc, lower(r.faction_name) asc`,
  );
}

export async function upsertReputation(
  input: ReputationInput,
): Promise<CrewmateReputation> {
  const data = validateReputation(input);
  const crewmate = await sql<{ id: string }>(
    `select id from crewmates where id = $1`,
    [data.crewmateId],
  );
  if (!crewmate[0]) throw new Error("Crewmate not found.");

  const existing = await sql<{ id: string }>(
    `select id from crewmate_reputations
     where crewmate_id = $1 and faction_id = $2`,
    [data.crewmateId, data.factionId],
  );

  if (existing[0]) {
    const rows = await sql<CrewmateReputation>(
      `update crewmate_reputations
       set faction_name = $2,
           rep_value = $3,
           standing_label = $4,
           notes = $5,
           updated_at = now()
       where id = $1
       returning id, crewmate_id, faction_id, faction_name, rep_value,
                 standing_label, notes, updated_at, created_at`,
      [
        existing[0].id,
        data.factionName,
        data.repValue,
        data.standingLabel ?? null,
        data.notes ?? null,
      ],
    );
    return rows[0];
  }

  const id = randomUUID();
  const rows = await sql<CrewmateReputation>(
    `insert into crewmate_reputations (
       id, crewmate_id, faction_id, faction_name, rep_value, standing_label, notes
     ) values ($1, $2, $3, $4, $5, $6, $7)
     returning id, crewmate_id, faction_id, faction_name, rep_value,
               standing_label, notes, updated_at, created_at`,
    [
      id,
      data.crewmateId,
      data.factionId,
      data.factionName,
      data.repValue,
      data.standingLabel ?? null,
      data.notes ?? null,
    ],
  );
  return rows[0];
}

export async function deleteReputation(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from crewmate_reputations where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}

/** Shared ledger query: who meets a faction / mission-kind unlock threshold. */
export async function queryWhoCanRun(
  query: ReputationQuery,
): Promise<CrewmateReputation[]> {
  const factionId = query.factionId?.trim() || null;
  const minRep =
    typeof query.minRep === "number" && Number.isFinite(query.minRep)
      ? query.minRep
      : null;

  const params: unknown[] = [];
  const clauses: string[] = [];

  if (factionId) {
    params.push(factionId);
    clauses.push(`r.faction_id = $${params.length}`);
  }
  if (minRep != null) {
    params.push(minRep);
    clauses.push(`r.rep_value >= $${params.length}`);
  }

  const where = clauses.length > 0 ? `where ${clauses.join(" and ")}` : "";

  return sql<CrewmateReputation>(
    `select r.id, r.crewmate_id, r.faction_id, r.faction_name, r.rep_value,
            r.standing_label, r.notes, r.updated_at, r.created_at,
            c.name as crewmate_name, c.callsign as crewmate_callsign
     from crewmate_reputations r
     join crewmates c on c.id = r.crewmate_id
     ${where}
     order by r.rep_value desc, lower(c.name) asc`,
    params,
  );
}
