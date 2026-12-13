import { randomUUID } from "node:crypto";
import { sql } from "./db";
import type {
  MaterialSummary,
  MiningEntry,
  MiningInput,
} from "./mining-types";
import { QUALITY_MAX } from "./ore-quality-types";

export type {
  MaterialSummary,
  MiningEntry,
  MiningInput,
  QualityBandSummary,
} from "./mining-types";
export { MATERIAL_SUGGESTIONS } from "./mining-constants";

const ENTRY_COLUMNS = `id, material_name, material_type, quantity, ore_quality, quality,
            location, session_name, notes, mined_at, created_at, updated_at`;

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
    !Number.isFinite(input.oreQuality) ||
    input.oreQuality < 0 ||
    input.oreQuality > QUALITY_MAX
  ) {
    throw new Error(`Quality must be between 0 and ${QUALITY_MAX}.`);
  }
  return {
    ...input,
    materialName,
    oreQuality: Math.round(input.oreQuality),
    materialType: cleanOptional(input.materialType) ?? undefined,
    location: cleanOptional(input.location) ?? undefined,
    sessionName: cleanOptional(input.sessionName) ?? undefined,
    notes: cleanOptional(input.notes) ?? undefined,
  };
}

export async function listMiningEntries(): Promise<MiningEntry[]> {
  return sql<MiningEntry>(
    `select ${ENTRY_COLUMNS}
     from mining_entries
     order by mined_at desc, created_at desc`,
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

export async function createMiningEntry(
  input: MiningInput,
): Promise<MiningEntry> {
  const data = validateInput(input);
  const id = randomUUID();
  const minedAt = data.minedAt?.trim() || new Date().toISOString();
  const rows = await sql<MiningEntry>(
    `insert into mining_entries (
       id, material_name, material_type, quantity, ore_quality,
       location, session_name, notes, mined_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)
     returning ${ENTRY_COLUMNS}`,
    [
      id,
      data.materialName,
      data.materialType ?? null,
      data.quantity,
      data.oreQuality,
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
       ore_quality = $5,
       location = $6,
       session_name = $7,
       notes = $8,
       mined_at = $9::timestamptz,
       updated_at = now()
     where id = $1
     returning ${ENTRY_COLUMNS}`,
    [
      id,
      data.materialName,
      data.materialType ?? null,
      data.quantity,
      data.oreQuality,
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
            avg(ore_quality)::float as avg_quality,
            min(ore_quality)::float as min_quality,
            max(ore_quality)::float as max_quality,
            (count(*) filter (where ore_quality is null))::int as legacy_count
     from mining_entries
     group by material_name
     order by total_quantity desc, material_name asc`,
  );
}
