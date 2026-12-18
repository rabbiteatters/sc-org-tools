"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AccountOrg } from "@/lib/auth/account-types";
import type { EntryVisibility } from "@/lib/auth/visibility";
import { orgSidFromPathname } from "@/lib/app-paths";
import { hrefPath } from "@/lib/channel";

type SessionPayload = {
  user: {
    orgs?: AccountOrg[];
    selectedOrgSid?: string | null;
  } | null;
};

/**
 * Private vs share-to-orgs control for mining / storage / craft forms.
 * Defaults follow the URL view: personal → private; /{ORG}/… → shared to that org.
 * Personal view still lists orgs for multi-select sharing.
 */
export function VisibilityFields({
  orgs: orgsProp,
  defaultVisibility,
  defaultSharedOrgSids,
  selectedOrgSid: selectedOrgSidProp,
}: {
  orgs?: AccountOrg[];
  defaultVisibility?: EntryVisibility;
  defaultSharedOrgSids?: string[];
  selectedOrgSid?: string | null;
}) {
  const pathname = usePathname();
  const viewOrg = orgSidFromPathname(pathname);
  // URL org view wins; otherwise an explicit prop; otherwise personal/private.
  const selectedOrgSid = viewOrg ?? selectedOrgSidProp ?? null;
  const resolvedDefault: EntryVisibility = selectedOrgSid
    ? "shared"
    : (defaultVisibility ?? "private");
  const resolvedShared = selectedOrgSid
    ? [selectedOrgSid]
    : (defaultSharedOrgSids ?? []);

  const [orgs, setOrgs] = useState<AccountOrg[]>(orgsProp ?? []);

  useEffect(() => {
    if (orgsProp && orgsProp.length > 0) {
      setOrgs(orgsProp);
      return;
    }
    let cancelled = false;
    fetch(hrefPath("/api/auth/session"), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: SessionPayload | null) => {
        if (cancelled || !body?.user?.orgs) return;
        setOrgs(body.user.orgs);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [orgsProp]);

  const options =
    orgs.length > 0
      ? orgs
      : selectedOrgSid
        ? [{ sid: selectedOrgSid, name: selectedOrgSid, rank: null, main: false, configured: true }]
        : [];
  const defaults = new Set(
    (resolvedShared.length ? resolvedShared : selectedOrgSid ? [selectedOrgSid] : []).map(
      (sid) => sid.toUpperCase(),
    ),
  );

  return (
    <fieldset className="visibility-fields" data-testid="visibility-fields">
      <legend>Visibility</legend>
      <p className="form-hint" data-testid="visibility-default-hint">
        {selectedOrgSid
          ? `Org view (${selectedOrgSid}): new entries default to shared with this org.`
          : "Personal view: new entries default to private. You can still share to one or more orgs."}
      </p>
      <label className="visibility-option">
        <input
          type="radio"
          name="visibility"
          value="private"
          defaultChecked={resolvedDefault !== "shared"}
        />
        <span>
          <strong>Private</strong>
          <span className="form-hint">Only you can see this entry.</span>
        </span>
      </label>
      <label className="visibility-option">
        <input
          type="radio"
          name="visibility"
          value="shared"
          defaultChecked={resolvedDefault === "shared"}
          disabled={options.length === 0}
        />
        <span>
          <strong>Shared with org(s)</strong>
          <span className="form-hint">
            {options.length === 0
              ? "Join an organisation (and verify on Profile) to share."
              : "Members of the selected orgs can see it. Multi-select is available in personal view."}
          </span>
        </span>
      </label>
      {options.length > 0 ? (
        <div className="visibility-orgs" data-testid="visibility-orgs">
          {options.map((org) => (
            <label key={org.sid} className="visibility-org">
              <input
                type="checkbox"
                name="sharedOrgSids"
                value={org.sid}
                defaultChecked={defaults.has(org.sid.toUpperCase())}
              />
              <span>
                {org.name ?? org.sid}
                <span className="account-org-sid"> {org.sid}</span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}
