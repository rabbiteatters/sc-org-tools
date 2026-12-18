"use server";

import { revalidatePath } from "next/cache";
import { normalizeOrgSid, orgPath } from "@/lib/app-paths";
import { currentAccount } from "@/lib/auth/accounts";
import { isAppOwner } from "@/lib/auth/app-owner";
import { ORG_HUB_TTL_MS } from "@/lib/org-hub-cache";
import { fetchOrgHub } from "@/lib/rsi/client";

export type OrgHubReloadResult =
  | { ok: true; fetchedAt: number; adminBypass: boolean }
  | {
      ok: false;
      error: string;
      reloadAvailableAt?: number;
    };

/**
 * Force-reload org hub info + member list from RSI.
 * Cooldown matches the hub cache TTL (30 minutes), except the app owner
 * (server admin) may reload anytime.
 */
export async function reloadOrgHubAction(formData: FormData): Promise<OrgHubReloadResult> {
  const sid = normalizeOrgSid(String(formData.get("orgSid") ?? ""));
  if (!sid) return { ok: false, error: "Unknown organisation." };

  const account = await currentAccount();
  const adminBypass = isAppOwner(account?.discord_id);
  const hub = await fetchOrgHub(sid, { fresh: true, bypassCooldown: adminBypass });
  if (hub.reloadBlocked) {
    const availableAt = hub.reloadAvailableAt ?? Date.now() + ORG_HUB_TTL_MS;
    const mins = Math.max(1, Math.ceil((availableAt - Date.now()) / 60_000));
    return {
      ok: false,
      error: `Reload available again in about ${mins} minute${mins === 1 ? "" : "s"}.`,
      reloadAvailableAt: availableAt,
    };
  }

  revalidatePath(orgPath(sid, "org"));
  return { ok: true, fetchedAt: hub.fetchedAt ?? Date.now(), adminBypass };
}
