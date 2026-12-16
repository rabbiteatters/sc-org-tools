"use client";

import type { AccountOrg } from "@/lib/auth/account-types";
import type { EntryVisibility } from "@/lib/auth/visibility";

/** Private vs share-to-orgs control for mining / storage / craft forms. */
export function VisibilityFields({
  orgs = [],
  defaultVisibility = "private",
  defaultSharedOrgSids = [],
  selectedOrgSid = null,
}: {
  orgs?: AccountOrg[];
  defaultVisibility?: EntryVisibility;
  defaultSharedOrgSids?: string[];
  selectedOrgSid?: string | null;
}) {
  const options =
    orgs.length > 0
      ? orgs
      : selectedOrgSid
        ? [{ sid: selectedOrgSid, name: selectedOrgSid, rank: null, main: false, configured: true }]
        : [];
  const defaults = new Set(
    (defaultSharedOrgSids.length ? defaultSharedOrgSids : selectedOrgSid ? [selectedOrgSid] : []).map(
      (sid) => sid.toUpperCase(),
    ),
  );

  return (
    <fieldset className="visibility-fields" data-testid="visibility-fields">
      <legend>Visibility</legend>
      <label className="visibility-option">
        <input
          type="radio"
          name="visibility"
          value="private"
          defaultChecked={defaultVisibility !== "shared"}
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
          defaultChecked={defaultVisibility === "shared"}
          disabled={options.length === 0}
        />
        <span>
          <strong>Shared with org(s)</strong>
          <span className="form-hint">
            {options.length === 0
              ? "Select an organisation on Account first."
              : "Members of the selected orgs can see it."}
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
