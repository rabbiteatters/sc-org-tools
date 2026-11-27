import { randomUUID } from "node:crypto";
import { sql } from "./db";
import type {
  MaterialSummary,
  MiningEntry,
  MiningInput,
  QualitySummary,
} from "./mining-types";

export type {
  MaterialSummary,
  MiningEntry,
  MiningInput,
  QualitySummary,
} from "./mining-types";
export { MATERIAL_SUGGESTIONS } from "./mining-constants";

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function validateInput(input: MiningInput): MiningInput {
  const materialName = input.materialName.trim();
  if (!materialName) {
    throw new Error("Material name is required.");
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error("Quantity must be greater than zero.");
  }
  if (
    !Number.isFinite(input.quality) ||
    input.quality < 0 ||
    input.quality > 100
  ) {
    throw new Error("Quality must be between 0 and 100.");
  }
  return {
    ...input,
    materialName,
    materialType: cleanOptional(input.materialType) ?? undefined,
    location: cleanOptional(input.location) ?? undefined,
    sessionName: cleanOptional(input.sessionName) ?? undefined,
    notes: cleanOptional(input.notes) ?? undefined,
  };
}

export async function listMiningEntries(): Promise<MiningEntry[]> {
  return sql<MiningEntry>(
    `select id, material_name, material_type, quantity, quality,
            location, session_name, notes, mined_at, created_at, updated_at
     from mining_entries
     order by mined_at desc, created_at desc`,
  );
}

export async function getMiningEntry(id: string): Promise<MiningEntry | null> {
  const rows = await sql<MiningEntry>(
    `select id, material_name, material_type, quantity, quality,
            location, session_name, notes, mined_at, created_at, updated_at
     from mining_entries
     where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function createMiningEntry(
  input: MiningInput,
): Promise<MiningEntry> {
  const data = validateInput(input);
  const id = randomUUID();
  const minedAt = data.minedAt?.trim() || new Date().toISOString();
  const rows = await sql<MiningEntry>(
    `insert into mining_entries (
       id, material_name, material_type, quantity, quality,
       location, session_name, notes, mined_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)
     returning id, material_name, material_type, quantity, quality,
               location, session_name, notes, mined_at, created_at, updated_at`,
    [
      id,
      data.materialName,
      data.materialType ?? null,
      data.quantity,
      data.quality,
      data.location ?? null,
      data.sessionName ?? null,
      data.notes ?? null,
      minedAt,
    ],
  );
  return rows[0];
}

export async function updateMiningEntry(
  id: string,
  input: MiningInput,
): Promise<MiningEntry | null> {
  const data = validateInput(input);
  const minedAt = data.minedAt?.trim() || new Date().toISOString();
  const rows = await sql<MiningEntry>(
    `update mining_entries set
       material_name = $2,
       material_type = $3,
       quantity = $4,
       quality = $5,
       location = $6,
       session_name = $7,
       notes = $8,
       mined_at = $9::timestamptz,
       updated_at = now()
     where id = $1
     returning id, material_name, material_type, quantity, quality,
               location, session_name, notes, mined_at, created_at, updated_at`,
    [
      id,
      data.materialName,
      data.materialType ?? null,
      data.quantity,
      data.quality,
      data.location ?? null,
      data.sessionName ?? null,
      data.notes ?? null,
      minedAt,
    ],
  );
  return rows[0] ?? null;
}

export async function deleteMiningEntry(id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from mining_entries where id = $1 returning id`,
    [id],
  );
  return rows.length > 0;
}

export async function summarizeByMaterial(): Promise<MaterialSummary[]> {
  return sql<MaterialSummary>(
    `select material_name,
            count(*)::int as entry_count,
            coalesce(sum(quantity), 0)::float as total_quantity,
            coalesce(avg(quality), 0)::float as avg_quality,
            coalesce(min(quality), 0)::float as min_quality,
            coalesce(max(quality), 0)::float as max_quality
     from mining_entries
     group by material_name
     order by total_quantity desc, material_name asc`,
  );
}

export async function summarizeByQuality(): Promise<QualitySummary[]> {
  return sql<QualitySummary>(
    `select case
              when quality >= 90 then '90–100%'
              when quality >= 75 then '75–89%'
              when quality >= 50 then '50–74%'
              when quality >= 25 then '25–49%'
              else '0–24%'
            end as quality_band,
            count(*)::int as entry_count,
            coalesce(sum(quantity), 0)::float as total_quantity
     from mining_entries
     group by 1
     order by min(quality) desc`,
  );
}
