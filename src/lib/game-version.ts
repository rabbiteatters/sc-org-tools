import { randomUUID } from "node:crypto";
import { isAppOwner } from "./auth/app-owner";
import { currentAccount } from "./auth/accounts";
import { authEnabled } from "./auth/config";
import { sql } from "./db";
import {
  FALLBACK_LIVE_VERSION,
  FALLBACK_SHORT_VERSION,
} from "./game-version-fallback";
import { resolvePatchSignal } from "./game-version-signals";
import type {
  GamePatchEvent,
  GameVersionState,
  GameVersionStatus,
  InventorySnapshotLine,
  LiveGameVersion,
  PatchEventStatus,
  WipeConfidence,
} from "./game-version-types";

const SCMDB_MIRROR =
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data/versions.json";
const SCMDB_BASE = "https://scmdb.net/data/versions.json";
const UEX_VERSIONS = "https://api.uexcorp.uk/2.0/game_versions";
const CACHE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

type CacheState = { live: LiveGameVersion; fetchedAt: number };
let memoryCache: CacheState | null = null;

type ScmdbRow = { version?: string };
type UexBody = {
  status?: string;
  data?: { live?: string; ptu?: string };
};

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function shortOf(version: string): string {
  const match = version.trim().match(/^(\d+\.\d+(?:\.\d+)?)/);
  return match?.[1] ?? version.trim();
}

function channelOf(version: string): LiveGameVersion["channel"] {
  if (/-ptu\./i.test(version) || /-evocati\./i.test(version)) return "ptu";
  if (/-live\./i.test(version)) return "live";
  // Short UEX-style versions (e.g. 4.10.3) are treated as live.
  return "live";
}

async function fetchFromScmdb(): Promise<LiveGameVersion> {
  let lastError: unknown = null;
  for (const url of [SCMDB_MIRROR, SCMDB_BASE]) {
    try {
      const rows = await fetchJson<ScmdbRow[]>(url);
      const liveRow =
        rows.find((row) => /-live\./i.test(row.version ?? "")) ?? rows[0];
      const version = liveRow?.version?.trim();
      if (!version) throw new Error("SCMDB versions.json empty");
      const now = new Date().toISOString();
      return {
        version,
        shortVersion: shortOf(version),
        channel: channelOf(version),
        source: "scmdb",
        fetchedAt: now,
        statusMessage: `Live build from SCMDB versions.json (${version}).`,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("SCMDB fetch failed");
}

async function fetchFromUex(): Promise<LiveGameVersion> {
  const body = await fetchJson<UexBody>(UEX_VERSIONS);
  const short = body.data?.live?.trim();
  if (!short) throw new Error("UEX game_versions missing live");
  const now = new Date().toISOString();
  return {
    version: short,
    shortVersion: short,
    channel: "live",
    source: "uex",
    fetchedAt: now,
    statusMessage: `Live channel from UEX game_versions (${short}).`,
  };
}

function fallbackLive(): LiveGameVersion {
  return {
    version: FALLBACK_LIVE_VERSION,
    shortVersion: FALLBACK_SHORT_VERSION,
    channel: "live",
    source: "fallback",
    fetchedAt: new Date().toISOString(),
    statusMessage: `Fallback bundled live version (${FALLBACK_LIVE_VERSION}).`,
  };
}

/** Fetch current live game version (SCMDB full build, then UEX short, then fallback). */
export async function fetchLiveGameVersion(
  options: { bypassCache?: boolean } = {},
): Promise<LiveGameVersion> {
  const now = Date.now();
  if (
    !options.bypassCache &&
    memoryCache &&
    now - memoryCache.fetchedAt < CACHE_TTL_MS
  ) {
    return {
      ...memoryCache.live,
      source: memoryCache.live.source === "fallback" ? "fallback" : "cached",
      statusMessage: `Cached ${memoryCache.live.statusMessage}`,
    };
  }

  try {
    const live = await fetchFromScmdb();
    memoryCache = { live, fetchedAt: now };
    return live;
  } catch {
    try {
      const live = await fetchFromUex();
      memoryCache = { live, fetchedAt: now };
      return live;
    } catch {
      const live = fallbackLive();
      memoryCache = { live, fetchedAt: now };
      return live;
    }
  }
}

function mapState(row: {
  live_version: string | null;
  short_version: string | null;
  channel: string | null;
  source: string | null;
  checked_at: string | Date | null;
  acknowledged_version: string | null;
  acknowledged_at: string | Date | null;
}): GameVersionState {
  return {
    liveVersion: row.live_version,
    shortVersion: row.short_version,
    channel: row.channel,
    source: row.source,
    checkedAt: row.checked_at ? new Date(row.checked_at).toISOString() : null,
    acknowledgedVersion: row.acknowledged_version,
    acknowledgedAt: row.acknowledged_at
      ? new Date(row.acknowledged_at).toISOString()
      : null,
  };
}

function mapEvent(row: {
  id: string;
  from_version: string | null;
  to_version: string;
  detected_at: string | Date;
  wipe: boolean | null;
  wipe_confidence: WipeConfidence;
  home_before: string | null;
  home_after: string | null;
  home_changed: boolean;
  items_moved: number;
  lost_item_count: number;
  status: PatchEventStatus;
  notes: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | Date | null;
  applied_at: string | Date | null;
}): GamePatchEvent {
  return {
    id: row.id,
    fromVersion: row.from_version,
    toVersion: row.to_version,
    detectedAt: new Date(row.detected_at).toISOString(),
    wipe: row.wipe,
    wipeConfidence: row.wipe_confidence,
    homeBefore: row.home_before,
    homeAfter: row.home_after,
    homeChanged: row.home_changed,
    itemsMoved: Number(row.items_moved) || 0,
    lostItemCount: Number(row.lost_item_count) || 0,
    status: row.status,
    notes: row.notes,
    acknowledgedBy: row.acknowledged_by,
    acknowledgedAt: row.acknowledged_at
      ? new Date(row.acknowledged_at).toISOString()
      : null,
    appliedAt: row.applied_at ? new Date(row.applied_at).toISOString() : null,
  };
}

async function loadState(): Promise<GameVersionState> {
  const rows = await sql<{
    live_version: string | null;
    short_version: string | null;
    channel: string | null;
    source: string | null;
    checked_at: string | Date | null;
    acknowledged_version: string | null;
    acknowledged_at: string | Date | null;
  }>(
    `select live_version, short_version, channel, source, checked_at,
            acknowledged_version, acknowledged_at
     from game_version_state where id = 'default'`,
  );
  if (!rows[0]) {
    await sql(`insert into game_version_state (id) values ('default') on conflict do nothing`);
    return mapState({
      live_version: null,
      short_version: null,
      channel: null,
      source: null,
      checked_at: null,
      acknowledged_version: null,
      acknowledged_at: null,
    });
  }
  return mapState(rows[0]);
}

async function saveChecked(live: LiveGameVersion): Promise<void> {
  await sql(
    `insert into game_version_state (
       id, live_version, short_version, channel, source, checked_at, updated_at
     ) values ('default', $1, $2, $3, $4, now(), now())
     on conflict (id) do update set
       live_version = excluded.live_version,
       short_version = excluded.short_version,
       channel = excluded.channel,
       source = excluded.source,
       checked_at = excluded.checked_at,
       updated_at = now()`,
    [live.version, live.shortVersion, live.channel, live.source],
  );
}

async function seedAcknowledged(live: LiveGameVersion): Promise<void> {
  await sql(
    `update game_version_state
     set acknowledged_version = $1,
         acknowledged_at = now(),
         live_version = $1,
         short_version = $2,
         channel = $3,
         source = $4,
         checked_at = now(),
         updated_at = now()
     where id = 'default' and acknowledged_version is null`,
    [live.version, live.shortVersion, live.channel, live.source],
  );
}

function versionsDiffer(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return Boolean(a || b);
  if (a === b) return false;
  // Treat short vs full for the same build as equal (4.10.3 vs 4.10.3-live.…).
  const shortA = shortOf(a);
  const shortB = shortOf(b);
  if (shortA === shortB && (a.startsWith(shortA) || b.startsWith(shortB))) {
    // If one is exactly the short form and the other is short+suffix, same build.
    if (a === shortA || b === shortB) return false;
  }
  return true;
}

async function findPending(toVersion: string): Promise<GamePatchEvent | null> {
  const rows = await sql<{
    id: string;
    from_version: string | null;
    to_version: string;
    detected_at: string | Date;
    wipe: boolean | null;
    wipe_confidence: WipeConfidence;
    home_before: string | null;
    home_after: string | null;
    home_changed: boolean;
    items_moved: number;
    lost_item_count: number;
    status: PatchEventStatus;
    notes: string | null;
    acknowledged_by: string | null;
    acknowledged_at: string | Date | null;
    applied_at: string | Date | null;
  }>(
    `select * from game_patch_events
     where status = 'pending' and to_version = $1
     order by detected_at desc
     limit 1`,
    [toVersion],
  );
  return rows[0] ? mapEvent(rows[0]) : null;
}

async function latestPending(): Promise<GamePatchEvent | null> {
  const rows = await sql<{
    id: string;
    from_version: string | null;
    to_version: string;
    detected_at: string | Date;
    wipe: boolean | null;
    wipe_confidence: WipeConfidence;
    home_before: string | null;
    home_after: string | null;
    home_changed: boolean;
    items_moved: number;
    lost_item_count: number;
    status: PatchEventStatus;
    notes: string | null;
    acknowledged_by: string | null;
    acknowledged_at: string | Date | null;
    applied_at: string | Date | null;
  }>(
    `select * from game_patch_events
     where status = 'pending'
     order by detected_at desc
     limit 1`,
  );
  return rows[0] ? mapEvent(rows[0]) : null;
}

async function currentHomeLocation(): Promise<string | null> {
  const orgs = await sql<{ home_location: string | null }>(
    `select home_location from app_orgs
     where home_location is not null and trim(home_location) <> ''
     order by updated_at desc nulls last
     limit 1`,
  ).catch(() => [] as { home_location: string | null }[]);
  if (orgs[0]?.home_location?.trim()) return orgs[0].home_location.trim();
  const settings = await sql<{ value: string | null }>(
    `select value from app_settings where key = 'base_location' limit 1`,
  ).catch(() => [] as { value: string | null }[]);
  return settings[0]?.value?.trim() || null;
}

async function captureInventorySnapshot(): Promise<InventorySnapshotLine[]> {
  const mining = await sql<{
    id: string;
    material_name: string;
    quantity: number;
    location: string | null;
  }>(
    `select id, material_name, quantity::float as quantity, location
     from mining_entries
     order by lower(material_name), mined_at desc`,
  ).catch(() => []);
  const stock = await sql<{
    id: string;
    item_name: string;
    quantity: number;
    category: string;
  }>(
    `select id, item_name, quantity::float as quantity, category
     from stock_items
     order by lower(item_name)`,
  ).catch(() => []);

  const lines: InventorySnapshotLine[] = [];
  for (const row of mining) {
    lines.push({
      kind: "mining",
      id: row.id,
      name: row.material_name,
      quantity: Number(row.quantity) || 0,
      location: row.location,
      category: "material",
    });
  }
  for (const row of stock) {
    lines.push({
      kind: "stock",
      id: row.id,
      name: row.item_name,
      quantity: Number(row.quantity) || 0,
      location: null,
      category: row.category,
    });
  }
  return lines;
}

async function ensureSnapshot(
  eventId: string,
  kind: "pre_patch" | "lost_report",
  lines: InventorySnapshotLine[],
): Promise<void> {
  const existing = await sql<{ id: string }>(
    `select id from inventory_snapshots
     where patch_event_id = $1 and kind = $2
     limit 1`,
    [eventId, kind],
  );
  if (existing[0]) {
    await sql(
      `update inventory_snapshots set payload = $2::jsonb, created_at = now()
       where id = $1`,
      [existing[0].id, JSON.stringify(lines)],
    );
    return;
  }
  await sql(
    `insert into inventory_snapshots (id, patch_event_id, kind, payload)
     values ($1, $2, $3, $4::jsonb)`,
    [randomUUID(), eventId, kind, JSON.stringify(lines)],
  );
}

async function loadSnapshot(
  eventId: string,
  kind: "pre_patch" | "lost_report",
): Promise<InventorySnapshotLine[] | null> {
  const rows = await sql<{ payload: InventorySnapshotLine[] | string }>(
    `select payload from inventory_snapshots
     where patch_event_id = $1 and kind = $2
     limit 1`,
    [eventId, kind],
  );
  if (!rows[0]) return null;
  const payload = rows[0].payload;
  if (typeof payload === "string") {
    try {
      return JSON.parse(payload) as InventorySnapshotLine[];
    } catch {
      return null;
    }
  }
  return Array.isArray(payload) ? payload : null;
}

async function createPendingEvent(
  fromVersion: string | null,
  toVersion: string,
): Promise<GamePatchEvent> {
  const signal = resolvePatchSignal(fromVersion, toVersion);
  const homeBefore = await currentHomeLocation();
  const homeAfter = signal.homeAfter?.trim() || null;
  const homeChanged = Boolean(
    homeAfter && homeBefore && homeAfter.toLowerCase() !== homeBefore.toLowerCase(),
  ) || Boolean(homeAfter && !homeBefore);

  const id = randomUUID();
  await sql(
    `insert into game_patch_events (
       id, from_version, to_version, wipe, wipe_confidence,
       home_before, home_after, home_changed, notes, status
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')`,
    [
      id,
      fromVersion,
      toVersion,
      signal.wipe,
      signal.wipeConfidence,
      homeBefore,
      homeAfter,
      homeChanged,
      signal.notes,
    ],
  );

  const snapshot = await captureInventorySnapshot();
  await ensureSnapshot(id, "pre_patch", snapshot);

  const created = await findPending(toVersion);
  if (!created) throw new Error("Failed to create patch event");
  return created;
}

async function canManagePatch(): Promise<boolean> {
  if (!authEnabled()) return true;
  const account = await currentAccount();
  return isAppOwner(account?.discord_id);
}

/**
 * Check live version against persisted acknowledgement; open a pending patch
 * event (with inventory snapshot) when they differ.
 */
export async function getGameVersionStatus(): Promise<GameVersionStatus> {
  const live = await fetchLiveGameVersion();
  await saveChecked(live);

  let state = await loadState();
  if (!state.acknowledgedVersion) {
    await seedAcknowledged(live);
    state = await loadState();
  }

  const updateAvailable = versionsDiffer(live.version, state.acknowledgedVersion);
  let pending: GamePatchEvent | null = null;

  if (updateAvailable) {
    pending = await findPending(live.version);
    if (!pending) {
      // Reuse a pending event for the same short version if one exists.
      const open = await latestPending();
      if (open && !versionsDiffer(open.toVersion, live.version)) {
        pending = open;
      } else {
        pending = await createPendingEvent(state.acknowledgedVersion, live.version);
      }
    }
  } else {
    pending = null;
  }

  let inventorySnapshot: InventorySnapshotLine[] | null = null;
  let lostReport: InventorySnapshotLine[] | null = null;
  if (pending) {
    inventorySnapshot = await loadSnapshot(pending.id, "pre_patch");
    lostReport =
      (await loadSnapshot(pending.id, "lost_report")) ??
      (pending.wipe ? inventorySnapshot : null);
  }

  return {
    live,
    state,
    updateAvailable,
    pending,
    inventorySnapshot,
    lostReport,
    canManage: await canManagePatch(),
  };
}

export type ApplyPatchInput = {
  wipe?: boolean | null;
  homeAfter?: string | null;
  /** Clear mining + stock inventory when wipe is confirmed. */
  clearWipedInventory?: boolean;
  notes?: string | null;
};

async function assertCanManage(): Promise<string | null> {
  if (!authEnabled()) return null;
  const account = await currentAccount();
  if (!isAppOwner(account?.discord_id)) {
    throw new Error("Only the app owner can apply patch updates.");
  }
  return account?.discord_id ?? null;
}

/** Move every mining entry to the new home location (SC hangar reset semantics). */
async function moveAllItemsToHome(homeAfter: string): Promise<number> {
  const rows = await sql<{ id: string }>(
    `update mining_entries
     set location = $1, updated_at = now()
     where coalesce(location, '') is distinct from $1
     returning id`,
    [homeAfter],
  );
  await sql(
    `update app_orgs
     set home_location = $1, updated_at = now()
     where home_location is distinct from $1`,
    [homeAfter],
  ).catch(() => undefined);
  await sql(
    `insert into app_settings (key, value, updated_at) values ('base_location', $1, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [homeAfter],
  ).catch(() => undefined);
  return rows.length;
}

async function clearAllInventory(): Promise<number> {
  const mining = await sql<{ id: string }>(
    `delete from mining_entries returning id`,
  );
  const stock = await sql<{ id: string }>(`delete from stock_items returning id`);
  return mining.length + stock.length;
}

/**
 * Apply a pending patch event: record wipe, move items on home change, build
 * lost-item report, optionally clear wiped inventory, then acknowledge version.
 */
export async function applyPatchEvent(
  eventId: string,
  input: ApplyPatchInput = {},
): Promise<GamePatchEvent> {
  const actor = await assertCanManage();
  const rows = await sql<{
    id: string;
    from_version: string | null;
    to_version: string;
    detected_at: string | Date;
    wipe: boolean | null;
    wipe_confidence: WipeConfidence;
    home_before: string | null;
    home_after: string | null;
    home_changed: boolean;
    items_moved: number;
    lost_item_count: number;
    status: PatchEventStatus;
    notes: string | null;
    acknowledged_by: string | null;
    acknowledged_at: string | Date | null;
    applied_at: string | Date | null;
  }>(`select * from game_patch_events where id = $1`, [eventId]);
  const row = rows[0];
  if (!row) throw new Error("Patch event not found.");
  if (row.status !== "pending") throw new Error("Patch event is not pending.");

  const wipe =
    input.wipe === undefined ? row.wipe : input.wipe;
  const wipeConfidence: WipeConfidence =
    input.wipe === undefined ? row.wipe_confidence : "manual";
  const homeAfter =
    input.homeAfter === undefined
      ? row.home_after
      : input.homeAfter?.trim() || null;
  const homeBefore = row.home_before ?? (await currentHomeLocation());
  const homeChanged = Boolean(
    homeAfter &&
      (!homeBefore || homeAfter.toLowerCase() !== homeBefore.toLowerCase()),
  );

  const pre =
    (await loadSnapshot(eventId, "pre_patch")) ??
    (await captureInventorySnapshot());
  await ensureSnapshot(eventId, "pre_patch", pre);

  let itemsMoved = 0;
  let lostLines: InventorySnapshotLine[] = [];

  if (!wipe && input.clearWipedInventory) {
    throw new Error("clearWipedInventory requires wipe confirmation.");
  }

  if (wipe) {
    // Full wipe: tracked inventory is at risk / lost; optionally clear the DB.
    lostLines = pre;
    if (input.clearWipedInventory) {
      await clearAllInventory();
    }
    // Still record the post-wipe home if CIG also moved homes this patch.
    if (homeChanged && homeAfter) {
      await sql(
        `update app_orgs
         set home_location = $1, updated_at = now()
         where home_location is distinct from $1`,
        [homeAfter],
      ).catch(() => undefined);
      await sql(
        `insert into app_settings (key, value, updated_at) values ('base_location', $1, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [homeAfter],
      ).catch(() => undefined);
    }
  } else if (homeChanged && homeAfter) {
    // No wipe: SC moves hangar contents to the new home — mirror that here.
    itemsMoved = await moveAllItemsToHome(homeAfter);
  }

  await ensureSnapshot(eventId, "lost_report", lostLines);

  const notes =
    input.notes === undefined
      ? row.notes
      : input.notes?.trim() || null;

  await sql(
    `update game_patch_events set
       wipe = $2,
       wipe_confidence = $3,
       home_before = $4,
       home_after = $5,
       home_changed = $6,
       items_moved = $7,
       lost_item_count = $8,
       notes = $9,
       status = 'applied',
       acknowledged_by = $10,
       acknowledged_at = now(),
       applied_at = now()
     where id = $1`,
    [
      eventId,
      wipe,
      wipeConfidence,
      homeBefore,
      homeAfter,
      homeChanged,
      itemsMoved,
      lostLines.length,
      notes,
      actor,
    ],
  );

  const live = await fetchLiveGameVersion({ bypassCache: true });
  await sql(
    `update game_version_state set
       acknowledged_version = $1,
       acknowledged_at = now(),
       live_version = $2,
       short_version = $3,
       channel = $4,
       source = $5,
       checked_at = now(),
       updated_at = now()
     where id = 'default'`,
    [
      row.to_version,
      live.version,
      live.shortVersion,
      live.channel,
      live.source,
    ],
  );

  // Dismiss any other stale pending events for older targets.
  await sql(
    `update game_patch_events
     set status = 'dismissed', acknowledged_at = now()
     where status = 'pending' and id <> $1`,
    [eventId],
  );

  const updated = await sql<{
    id: string;
    from_version: string | null;
    to_version: string;
    detected_at: string | Date;
    wipe: boolean | null;
    wipe_confidence: WipeConfidence;
    home_before: string | null;
    home_after: string | null;
    home_changed: boolean;
    items_moved: number;
    lost_item_count: number;
    status: PatchEventStatus;
    notes: string | null;
    acknowledged_by: string | null;
    acknowledged_at: string | Date | null;
    applied_at: string | Date | null;
  }>(`select * from game_patch_events where id = $1`, [eventId]);
  return mapEvent(updated[0]!);
}

/** Dismiss a pending patch without moving/clearing inventory (still acknowledges). */
export async function dismissPatchEvent(eventId: string): Promise<GamePatchEvent> {
  const actor = await assertCanManage();
  const rows = await sql<{
    id: string;
    to_version: string;
    status: PatchEventStatus;
  }>(`select id, to_version, status from game_patch_events where id = $1`, [
    eventId,
  ]);
  const row = rows[0];
  if (!row) throw new Error("Patch event not found.");
  if (row.status !== "pending") throw new Error("Patch event is not pending.");

  await sql(
    `update game_patch_events set
       status = 'dismissed',
       acknowledged_by = $2,
       acknowledged_at = now()
     where id = $1`,
    [eventId, actor],
  );
  await sql(
    `update game_version_state set
       acknowledged_version = $1,
       acknowledged_at = now(),
       updated_at = now()
     where id = 'default'`,
    [row.to_version],
  );

  const updated = await sql<{
    id: string;
    from_version: string | null;
    to_version: string;
    detected_at: string | Date;
    wipe: boolean | null;
    wipe_confidence: WipeConfidence;
    home_before: string | null;
    home_after: string | null;
    home_changed: boolean;
    items_moved: number;
    lost_item_count: number;
    status: PatchEventStatus;
    notes: string | null;
    acknowledged_by: string | null;
    acknowledged_at: string | Date | null;
    applied_at: string | Date | null;
  }>(`select * from game_patch_events where id = $1`, [eventId]);
  return mapEvent(updated[0]!);
}
