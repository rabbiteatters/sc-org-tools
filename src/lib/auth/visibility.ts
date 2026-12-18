import { SID_PATTERN } from "@/lib/rsi/parse";
import { authEnabled } from "./config";
import { activeOrgSid, currentAccount, type AccountRow } from "./accounts";
import { configuredOrgSids } from "@/lib/rsi/client";

export type EntryVisibility = "private" | "shared";

export type VisibilityInput = {
  visibility: EntryVisibility;
  sharedOrgSids: string[];
};

export type VisibilityRow = {
  owner_discord_id: string | null;
  visibility: EntryVisibility;
  shared_org_sids: string[] | null;
};

/** Parse create/edit form fields for private vs shared-to-orgs. */
export function visibilityFromForm(formData: FormData): VisibilityInput {
  const raw = String(formData.get("visibility") ?? "private").trim().toLowerCase();
  const visibility: EntryVisibility = raw === "shared" ? "shared" : "private";
  const fromMulti = formData.getAll("sharedOrgSids").map((value) => String(value));
  const fromCsv = String(formData.get("sharedOrgSidsCsv") ?? "")
    .split(/[,\s]+/)
    .filter(Boolean);
  const sids = [...fromMulti, ...fromCsv]
    .map((sid) => sid.trim().toUpperCase())
    .filter((sid) => SID_PATTERN.test(sid));
  return {
    visibility,
    sharedOrgSids: visibility === "shared" ? [...new Set(sids)] : [],
  };
}

/** Orgs the signed-in member can share into / see shared content from. */
export function viewerOrgSids(row: AccountRow | null): string[] {
  if (!row) return [];
  const sids = new Set<string>();
  const selected = activeOrgSid(row);
  if (selected) sids.add(selected);
  if (row.org_member) {
    for (const sid of configuredOrgSids()) sids.add(sid);
  }
  return [...sids];
}

/**
 * SQL predicate: legacy open rows, own rows, or shared to an org the viewer is in.
 * Returns clause + params starting at `start` ($start, $start+1, …).
 */
export function visibilityWhere(
  tableAlias: string,
  viewer: { discordId: string | null; orgSids: string[] },
  start = 1,
): { clause: string; params: unknown[]; next: number } {
  if (!authEnabled() || !viewer.discordId) {
    return { clause: "true", params: [], next: start };
  }
  const owner = `${tableAlias}.owner_discord_id`;
  const vis = `${tableAlias}.visibility`;
  const orgs = `${tableAlias}.shared_org_sids`;
  const params: unknown[] = [viewer.discordId];
  let next = start + 1;
  let sharedClause = "false";
  if (viewer.orgSids.length) {
    params.push(viewer.orgSids);
    sharedClause = `(${vis} = 'shared' and ${orgs} && $${start + 1}::text[])`;
    next = start + 2;
  }
  const clause = `(
    ${owner} is null
    or ${owner} = $${start}
    or ${sharedClause}
  )`;
  return { clause, params, next };
}

export async function currentVisibilityContext(): Promise<{
  discordId: string | null;
  orgSids: string[];
  defaultShare: VisibilityInput;
}> {
  const row = await currentAccount();
  const discordId = row?.discord_id ?? null;
  const orgSids = viewerOrgSids(row);
  const selected = row ? activeOrgSid(row) : null;
  return {
    discordId,
    orgSids,
    defaultShare: {
      visibility: selected ? "shared" : "private",
      sharedOrgSids: selected ? [selected] : [],
    },
  };
}
