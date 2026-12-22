"use client";

import { useState, useTransition } from "react";
import { setAvatarSourceAction } from "@/app/account-actions";
import { useNoticeToast } from "@/components/notice-toast";
import type { AccountView as Account } from "@/lib/auth/account-types";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import {
  avatarSourceLabel,
  nextAvatarSource,
  normalizeAvatarSource,
  profilePictureSrc,
} from "@/lib/auth/profile-prefs";
import { useRouter } from "@/lib/use-router";

export function ProfilePictureDisplay({
  src,
  name,
}: {
  src: string | null;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- RSI/Discord avatar hosts are not in next/image config
      <img
        className="account-avatar profile-rsi-avatar"
        src={src}
        alt=""
        width={64}
        height={64}
        data-testid="profile-picture"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      className="account-avatar account-avatar-fallback profile-rsi-avatar"
      data-testid="profile-picture"
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Click the picture to switch between the RSI picture and the Discord picture. */
export function ProfilePictureCycle({
  account,
  name,
  onRefresh,
}: {
  account: Account;
  name: string;
  onRefresh?: () => void;
}) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();
  const source = normalizeAvatarSource(account.avatarSource);
  const canCycle = Boolean(account.handleVerified && account.rsiHandle);
  const next = nextAvatarSource(source);

  function cycle() {
    if (!canCycle || pending) return;
    startTransition(async () => {
      const data = new FormData();
      data.set("avatarSource", next);
      const result = await setAvatarSourceAction(data);
      showNotice(
        result.ok
          ? { kind: "ok", text: result.notice }
          : { kind: "error", text: result.error },
      );
      notifyAuthChanged();
      if (onRefresh) onRefresh();
      else router.refresh();
    });
  }

  return (
    <button
      type="button"
      className="profile-picture-cycle"
      data-testid="profile-picture-cycle"
      data-avatar-source={source}
      disabled={!canCycle || pending}
      aria-label={
        canCycle
          ? `${avatarSourceLabel(source)} picture. Click to use the ${avatarSourceLabel(next)} picture.`
          : `${avatarSourceLabel(source)} picture`
      }
      onClick={cycle}
    >
      <ProfilePictureDisplay src={profilePictureSrc(account)} name={name} />
      <span className="profile-picture-source" data-testid="profile-picture-source">
        {avatarSourceLabel(source)}
      </span>
    </button>
  );
}
