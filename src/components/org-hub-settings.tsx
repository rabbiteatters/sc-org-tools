"use client";

import { useTransition } from "react";
import Link from "next/link";
import { initOrgAction, type ActionResult } from "@/app/account-actions";
import { useNoticeToast } from "@/components/notice-toast";
import type { AccountView as Account } from "@/lib/auth/account-types";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import { orgPath, paths } from "@/lib/app-paths";
import { hrefPath } from "@/lib/channel";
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

/** Open or initialize the saved default organisation hub. Default org itself is chosen on Profile. */
export function OrgHubSettings({
  account,
  onRefresh,
}: {
  account: Account;
  onRefresh?: () => void;
}) {
  const { pending, run } = useAccountAction(onRefresh);
  const verified = Boolean(account.handleVerified && account.rsiHandle);
  const sid = account.selectedOrgSid?.trim() || "";
  const org = (account.orgs ?? []).find((item) => item.sid.toUpperCase() === sid.toUpperCase()) ?? null;
  const configured = org ? org.configured : Boolean(account.selectedOrgInitialized);
  const label = org?.name ?? sid;

  if (!verified) {
    return (
      <p className="form-hint" data-testid="settings-hub-unverified">
        Verify your RSI handle on{" "}
        <a href={hrefPath(paths.profile)}>Profile</a> before opening an organisation hub.
      </p>
    );
  }

  if (!sid) {
    return (
      <p className="form-hint" data-testid="settings-hub-none">
        No default organisation. Choose one in Profile Settings, then open its hub here.
      </p>
    );
  }

  return (
    <div className="account-block" data-testid="settings-org-hub">
      <p className="form-hint" data-testid="settings-hub-org">
        Default organisation: {label} ({sid})
        {configured ? "" : ". Not set up yet — any member can initialize."}
      </p>
      <div className="form-actions">
        {!configured ? (
          <button
            type="button"
            className="btn-primary"
            data-testid={`init-org-${sid}`}
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              data.set("orgSid", sid);
              run(() => initOrgAction(data));
            }}
          >
            {pending ? "Working…" : "Initialize"}
          </button>
        ) : null}
        <Link
          href={orgPath(sid, "org")}
          className="btn-secondary"
          data-testid={`account-org-link-${sid}`}
        >
          Open hub
        </Link>
      </div>
    </div>
  );
}
