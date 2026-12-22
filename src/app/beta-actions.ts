"use server";

import { revalidatePath } from "next/cache";
import { currentAccount } from "@/lib/auth/accounts";
import { isAppOwner } from "@/lib/auth/app-owner";
import {
  approveBetaAccessRenew,
  createBetaInviteCode,
  dismissBetaAccessRenew,
  redeemBetaInviteCode,
  requestBetaAccessRenew,
  revokeBetaAccess,
  revokeBetaInviteCode,
} from "@/lib/auth/beta-access";
import { formatAccessDuration } from "@/lib/auth/beta-access-duration";
import { authEnabled } from "@/lib/auth/config";
import { paths } from "@/lib/app-paths";

export type BetaActionResult =
  | { ok: true; notice: string; code?: string }
  | { ok: false; error: string };

async function withSignedIn(
  task: (discordId: string) => Promise<BetaActionResult>,
): Promise<BetaActionResult> {
  try {
    if (!authEnabled()) return { ok: false, error: "Discord login is not configured." };
    const row = await currentAccount();
    if (!row) return { ok: false, error: "Sign in with Discord first." };
    const result = await task(row.discord_id);
    revalidatePath(paths.profile);
    revalidatePath(paths.settings);
    revalidatePath(paths.home);
    return result;
  } catch (error) {
    console.error("beta action failed", error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

export async function redeemBetaCodeAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const result = await redeemBetaInviteCode({
      discordId,
      code: String(formData.get("code") ?? ""),
    });
    if (!result.ok) return result;
    return { ok: true, notice: result.notice };
  });
}

export async function createBetaCodeAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    if (!isAppOwner(discordId)) {
      return { ok: false, error: "Only the app owner can create beta invite codes." };
    }
    const reusable = String(formData.get("reusable") ?? "1") !== "0";
    const custom = String(formData.get("code") ?? "").trim();
    const label = String(formData.get("label") ?? "").trim();
    const durationRaw = String(formData.get("accessDuration") ?? "").trim();
    let accessDurationSeconds: number | null = null;
    if (durationRaw) {
      const parsed = Number.parseInt(durationRaw, 10);
      if (!Number.isFinite(parsed) || parsed < 60) {
        return {
          ok: false,
          error: "Access duration must be at least 60 seconds, or permanent.",
        };
      }
      accessDurationSeconds = parsed;
    }
    const result = await createBetaInviteCode({
      createdBy: discordId,
      label: label || null,
      maxRedemptions: reusable ? null : 1,
      accessDurationSeconds,
      code: custom || null,
    });
    if (!result.ok) return result;
    const durationNote = `${formatAccessDuration(result.invite.accessDurationSeconds)} access`;
    return {
      ok: true,
      notice: reusable
        ? `Reusable invite ${result.invite.code} created (${durationNote}) — copy the shareable link.`
        : `One-time invite ${result.invite.code} created (${durationNote}) — copy the shareable link.`,
      code: result.invite.code,
    };
  });
}

export async function revokeBetaCodeAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const inviteId = String(formData.get("inviteId") ?? "");
    const result = await revokeBetaInviteCode({
      actorDiscordId: discordId,
      inviteId,
    });
    if (!result.ok) return result;
    return { ok: true, notice: "Invite code revoked." };
  });
}

export async function revokeBetaUserAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const target = String(formData.get("discordId") ?? "").trim();
    const result = await revokeBetaAccess({
      actorDiscordId: discordId,
      targetDiscordId: target,
    });
    if (!result.ok) return result;
    return { ok: true, notice: "Beta access revoked for that user." };
  });
}

export async function requestBetaRenewAction(): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const result = await requestBetaAccessRenew({ discordId });
    if (!result.ok) return result;
    return { ok: true, notice: "Renew requested. The app owner can restore your beta access." };
  });
}

export async function approveBetaRenewAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const target = String(formData.get("discordId") ?? "").trim();
    const result = await approveBetaAccessRenew({
      actorDiscordId: discordId,
      targetDiscordId: target,
    });
    if (!result.ok) return result;
    return { ok: true, notice: "Beta access restored for that user." };
  });
}

export async function dismissBetaRenewAction(formData: FormData): Promise<BetaActionResult> {
  return withSignedIn(async (discordId) => {
    const target = String(formData.get("discordId") ?? "").trim();
    const result = await dismissBetaAccessRenew({
      actorDiscordId: discordId,
      targetDiscordId: target,
    });
    if (!result.ok) return result;
    return { ok: true, notice: "Renew request dismissed." };
  });
}
