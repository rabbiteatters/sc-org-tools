"use client";

import { useTransition } from "react";
import {
  setProfileFieldAction,
  setProfileVisibilityAction,
  type ActionResult,
} from "@/app/account-actions";
import { useNoticeToast } from "@/components/notice-toast";
import type { AccountView as Account } from "@/lib/auth/account-types";
import {
  normalizeProfileFields,
  normalizeProfileVisibility,
  PROFILE_FIELD_OPTIONS,
  PROFILE_VISIBILITY_OPTIONS,
  profilePath,
  type ProfileField,
  type ProfileVisibility,
} from "@/lib/auth/profile-prefs";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { hrefPath } from "@/lib/channel";
import { useRouter } from "@/lib/use-router";

export function ProfileVisibilitySettings({
  account,
  onRefresh,
}: {
  account: Account;
  onRefresh?: () => void;
}) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();
  const current = normalizeProfileVisibility(account.profileVisibility);
  const fields = normalizeProfileFields(account.profileFields);
  const handle = account.handleVerified ? account.rsiHandle : null;

  function choose(visibility: ProfileVisibility) {
    if (pending || visibility === current) return;
    startTransition(async () => {
      const data = new FormData();
      data.set("visibility", visibility);
      const result: ActionResult = await setProfileVisibilityAction(data);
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

  function toggleField(field: ProfileField) {
    if (pending) return;
    startTransition(async () => {
      const data = new FormData();
      data.set("field", field);
      data.set("visible", fields[field] ? "0" : "1");
      const result: ActionResult = await setProfileFieldAction(data);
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
    <div className="account-block" data-testid="profile-visibility">
      <div className="profile-visibility-options" role="group" aria-label="Profile visibility">
        {PROFILE_VISIBILITY_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={current === option.value ? "btn-secondary active" : "btn-secondary"}
            data-testid={`profile-visibility-${option.value}`}
            aria-pressed={current === option.value}
            disabled={pending}
            onClick={() => choose(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="form-hint" data-testid="profile-visibility-hint">
        {PROFILE_VISIBILITY_OPTIONS.find((option) => option.value === current)?.hint}
      </p>
      <p className="form-hint">What others can see</p>
      <div className="profile-visibility-options" role="group" aria-label="What others can see" data-testid="profile-fields">
        {PROFILE_FIELD_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={fields[option.value] ? "btn-secondary active" : "btn-secondary"}
            data-testid={`profile-field-${option.value}`}
            aria-pressed={fields[option.value]}
            disabled={pending}
            onClick={() => toggleField(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {handle ? (
        <p className="form-hint">
          Share link:{" "}
          <a href={hrefPath(profilePath(handle))} data-testid="profile-share-link">
            {hrefPath(profilePath(handle))}
          </a>
        </p>
      ) : (
        <p className="form-hint" data-testid="profile-share-unverified">
          Verify your RSI handle to get a share link.
        </p>
      )}
    </div>
  );
}
