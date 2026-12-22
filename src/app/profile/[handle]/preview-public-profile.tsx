"use client";

import { use, useSyncExternalStore } from "react";
import {
  PublicProfileUnavailable,
  PublicProfileView,
} from "@/components/views/public-profile-view";
import type { PublicProfile } from "@/lib/auth/profile-access";
import {
  normalizeAvatarSource,
  normalizeProfileFields,
  normalizeProfileVisibility,
} from "@/lib/auth/profile-prefs";
import { accountStateFromLanding, getLandingAuth } from "@/preview/landing-auth";

function previewProfile(handle: string): PublicProfile | null {
  const auth = getLandingAuth();
  const state = accountStateFromLanding(auth);
  const account = state.account;
  if (!account?.handleVerified || !account.rsiHandle) return null;
  if (account.rsiHandle.toLowerCase() !== handle.trim().toLowerCase()) return null;
  const fields = normalizeProfileFields(auth.profileFields);
  return {
    handle: fields.handle ? account.rsiHandle : null,
    pictureSrc: null,
    avatarSource: fields.picture ? normalizeAvatarSource(auth.avatarSource) : null,
    discordName: fields.discord ? (account.globalName ?? account.username) : null,
    visibility: normalizeProfileVisibility(auth.profileVisibility),
    fields,
    orgs: fields.orgs
      ? (account.orgs ?? []).map((org) => ({
          sid: org.sid,
          name: org.name,
          rank: org.rank,
          main: org.main,
        }))
      : [],
    owner: true,
  };
}

function subscribe() {
  return () => {};
}

export function PreviewPublicProfile({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle: raw } = use(params);
  const handle = decodeURIComponent(raw ?? "");
  const snapshot = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(previewProfile(handle)),
    () => "",
  );
  if (!snapshot) return null;
  const profile = JSON.parse(snapshot) as PublicProfile | null;
  if (!profile) return <PublicProfileUnavailable />;
  return <PublicProfileView profile={profile} />;
}
