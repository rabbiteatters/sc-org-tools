"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  initOrgAction,
  selectOrgAction,
  type ActionResult,
} from "@/app/account-actions";
import { useNoticeToast } from "@/components/notice-toast";
import { ProfileOrgSelect } from "@/components/profile-org-select";
import type { AccountView as Account } from "@/lib/auth/account-types";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { orgPath } from "@/lib/app-paths";
import { useRouter } from "@/lib/use-router";

function useAccountAction(onRefresh?: () => void) {
  const router = useRouter();
  const { showNotice } = useNoticeToast();
  const [pending, startTransition] = useTransition();
  function run(task: () => Promise<ActionResult>) {
    startTransition(async () => {
      const result = await task();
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
  return { pending, run };
}

/** Default organisation for the header, plus setup for an org that is not initialized yet. */
export function DefaultOrgSettings({
  account,
  orgsLoading = false,
  orgsError = null,
  onRefresh,
}: {
  account: Account;
  orgsLoading?: boolean;
  orgsError?: string | null;
  onRefresh?: () => void;
}) {
  const { pending, run } = useAccountAction(onRefresh);
  const savedSid = account.selectedOrgSid ?? "";
  const [draftSid, setDraftSid] = useState(savedSid);
  const [syncedSid, setSyncedSid] = useState(savedSid);
  if (savedSid !== syncedSid) {
    setSyncedSid(savedSid);
    setDraftSid(savedSid);
  }

  const orgs = account.orgs ?? [];
  const dirty = draftSid.toUpperCase() !== savedSid.toUpperCase();
  const draftOrg =
    draftSid === ""
      ? null
      : (orgs.find((org) => org.sid.toUpperCase() === draftSid.toUpperCase()) ?? null);
  const draftNeedsInit = Boolean(draftOrg && !draftOrg.configured);
  const selectDisabled = pending || (orgs.length === 0 && !orgsLoading);

  return (
    <div className="account-block profile-orgs" data-testid="settings-default-org">
      <div className="profile-org-select-row">
        <ProfileOrgSelect
          value={draftSid}
          orgs={orgs}
          defaultSid={savedSid}
          disabled={selectDisabled}
          onChange={setDraftSid}
        />
        {draftNeedsInit ? (
          <p className="form-hint profile-org-init-hint" data-testid="profile-org-init-hint">
            Not set up yet — any member can initialize.
          </p>
        ) : null}
        <div
          className="profile-org-toolbar"
          data-testid={draftOrg ? "profile-org-selected" : "profile-org-none"}
        >
          {draftNeedsInit && draftOrg ? (
            <button
              type="button"
              className="btn-primary profile-org-init"
              data-testid={`init-org-${draftOrg.sid}`}
              disabled={pending}
              onClick={() => {
                const data = new FormData();
                data.set("orgSid", draftOrg.sid);
                run(() => initOrgAction(data));
              }}
            >
              {pending ? "Working…" : "Initialize"}
            </button>
          ) : null}
          {draftOrg ? (
            <Link
              href={orgPath(draftOrg.sid, "org")}
              className="btn-secondary"
              data-testid={`account-org-link-${draftOrg.sid}`}
            >
              Open hub
            </Link>
          ) : null}
          <button
            type="button"
            className="btn-secondary"
            data-testid="set-default-org"
            disabled={pending || !dirty}
            onClick={() => {
              const data = new FormData();
              data.set("orgSid", draftSid);
              run(() => selectOrgAction(data));
            }}
          >
            Set as default
          </button>
        </div>
      </div>

      {orgs.length === 0 ? (
        <p className="form-hint" data-testid="account-orgs-empty">
          {orgsLoading
            ? "Loading organisations from RSI…"
            : orgsError
              ? orgsError
              : "No public organisations listed on RSI yet."}
        </p>
      ) : null}

      {draftNeedsInit ? (
        <p className="form-hint profile-org-init-hint-mobile">
          Not set up yet — any member can initialize.
        </p>
      ) : null}
    </div>
  );
}
