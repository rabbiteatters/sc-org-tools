"use server";

import { revalidatePath } from "next/cache";
import { currentAccount } from "@/lib/auth/accounts";
import { authEnabled } from "@/lib/auth/config";
import { isAppOwner } from "@/lib/auth/app-owner";
import {
  clearMemberHomeLayout,
  saveMemberHomeLayout,
  saveOrgHomeLayout,
} from "@/lib/auth/home-layouts";
import {
  createOrgAnnouncement,
  deleteOrgAnnouncement,
  getOrgAnnouncement,
  updateOrgAnnouncement,
} from "@/lib/auth/org-announcements";
import { canEditOrgHomepage, getAppOrgMemberRank } from "@/lib/auth/orgs";
import { orgManagePath, orgPath, paths, normalizeOrgSid } from "@/lib/app-paths";
import type { HomeLayout } from "@/lib/home-widgets";

export type HomeActionResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

async function withSignedIn(
  task: (
    row: NonNullable<Awaited<ReturnType<typeof currentAccount>>>,
  ) => Promise<HomeActionResult>,
): Promise<HomeActionResult> {
  try {
    if (!authEnabled()) return { ok: false, error: "Discord login is not configured." };
    const row = await currentAccount();
    if (!row) return { ok: false, error: "Sign in with Discord first." };
    return await task(row);
  } catch (error) {
    console.error("home action failed", error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

function revalidateHome(orgSid: string | null) {
  revalidatePath(paths.home);
  if (orgSid) {
    revalidatePath(orgPath(orgSid, "home"));
    revalidatePath(orgManagePath(orgSid));
  }
}

async function memberOfOrg(
  row: NonNullable<Awaited<ReturnType<typeof currentAccount>>>,
  sid: string,
): Promise<{ isMember: boolean; rank: string | null }> {
  if (isAppOwner(row.discord_id)) {
    return { isMember: true, rank: row.org_rank };
  }
  const rosterRank = await getAppOrgMemberRank(sid, row.rsi_handle);
  if (rosterRank) {
    return { isMember: true, rank: rosterRank };
  }
  const selected = row.selected_org_sid?.toUpperCase() === sid;
  if (selected && row.org_member) {
    return { isMember: true, rank: row.org_rank };
  }
  return { isMember: false, rank: null };
}

export async function savePersonalHomeLayoutAction(
  layout: HomeLayout,
  orgSidRaw?: string | null,
): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const sid = normalizeOrgSid(orgSidRaw ?? null);
    const result = await saveMemberHomeLayout(row.discord_id, sid, layout);
    if (!result.ok) return result;
    revalidateHome(sid);
    return {
      ok: true,
      notice: sid
        ? "Your org homepage override was saved."
        : "Your personal homepage was saved.",
    };
  });
}

export async function resetHomeLayoutAction(
  orgSidRaw?: string | null,
): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const sid = normalizeOrgSid(orgSidRaw ?? null);
    const result = await clearMemberHomeLayout(row.discord_id, sid);
    if (!result.ok) return result;
    revalidateHome(sid);
    return result;
  });
}

export async function saveOrgHomeLayoutAction(
  orgSidRaw: string,
  layout: HomeLayout,
): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const sid = normalizeOrgSid(orgSidRaw);
    if (!sid) return { ok: false, error: "Organisation SID required." };
    const membership = await memberOfOrg(row, sid);
    const allowed = await canEditOrgHomepage(row.discord_id, sid, membership.rank, {
      orgMember: membership.isMember,
    });
    if (!allowed) {
      return {
        ok: false,
        error:
          "Only ranks with 4–5 stars, the top two ranks, or the app owner can edit the org homepage.",
      };
    }
    const result = await saveOrgHomeLayout(sid, layout);
    if (!result.ok) return result;
    revalidateHome(sid);
    return { ok: true, notice: result.notice };
  });
}

export async function createAnnouncementAction(input: {
  orgSid: string;
  title: string;
  body: string;
  published?: boolean;
  pinned?: boolean;
}): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const sid = normalizeOrgSid(input.orgSid);
    if (!sid) return { ok: false, error: "Organisation SID required." };
    const membership = await memberOfOrg(row, sid);
    const allowed = await canEditOrgHomepage(row.discord_id, sid, membership.rank, {
      orgMember: membership.isMember,
    });
    if (!allowed) {
      return {
        ok: false,
        error:
          "Only ranks with 4–5 stars, the top two ranks, or the app owner can post announcements.",
      };
    }
    const result = await createOrgAnnouncement({
      orgSid: sid,
      title: input.title,
      body: input.body,
      createdBy: row.discord_id,
      published: input.published,
      pinned: input.pinned,
    });
    if (!result.ok) return result;
    revalidateHome(sid);
    return { ok: true, notice: "Announcement published." };
  });
}

export async function updateAnnouncementAction(input: {
  id: string;
  title?: string;
  body?: string;
  published?: boolean;
  pinned?: boolean;
}): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const existing = await getOrgAnnouncement(input.id);
    if (!existing) return { ok: false, error: "Announcement not found." };
    const sid = existing.orgSid;
    const membership = await memberOfOrg(row, sid);
    const allowed = await canEditOrgHomepage(row.discord_id, sid, membership.rank, {
      orgMember: membership.isMember,
    });
    if (!allowed) {
      return {
        ok: false,
        error:
          "Only ranks with 4–5 stars, the top two ranks, or the app owner can edit announcements.",
      };
    }
    const result = await updateOrgAnnouncement({
      id: input.id,
      title: input.title,
      body: input.body,
      published: input.published,
      pinned: input.pinned,
      updatedBy: row.discord_id,
    });
    if (!result.ok) return result;
    revalidateHome(sid);
    return { ok: true, notice: "Announcement updated." };
  });
}

export async function deleteAnnouncementAction(id: string): Promise<HomeActionResult> {
  return withSignedIn(async (row) => {
    const existing = await getOrgAnnouncement(id);
    if (!existing) return { ok: false, error: "Announcement not found." };
    const sid = existing.orgSid;
    const membership = await memberOfOrg(row, sid);
    const allowed = await canEditOrgHomepage(row.discord_id, sid, membership.rank, {
      orgMember: membership.isMember,
    });
    if (!allowed) {
      return {
        ok: false,
        error:
          "Only ranks with 4–5 stars, the top two ranks, or the app owner can delete announcements.",
      };
    }
    const result = await deleteOrgAnnouncement(id);
    if (!result.ok) return result;
    revalidateHome(sid);
    return result;
  });
}
