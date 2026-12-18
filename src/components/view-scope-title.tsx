/**
 * Shared Personal/Org title chrome for pages that switch view via URL prefix.
 * Layout: `[Personal|Org]` → title → optional `[OrgName]` (SID fallback).
 * Chip metrics live on `.page-title-row` / `.view-scope-title` (equal size).
 */
export function ViewScopeTitle({
  title,
  orgSid = null,
  orgName = null,
  titleTestId = "view-title-text",
  scopeTestId = "view-scope-chip",
  orgNameTestId = "view-org-name-chip",
}: {
  title: string;
  orgSid?: string | null;
  /** Display name for the org-name chip; falls back to SID. */
  orgName?: string | null;
  titleTestId?: string;
  scopeTestId?: string;
  orgNameTestId?: string;
}) {
  const activeOrg = orgSid?.trim().toUpperCase() || null;
  const nameChip = (orgName?.trim() || activeOrg) ?? null;
  const scope = activeOrg ? "org" : "personal";

  return (
    <>
      <span
        className={`home-title-chip home-title-chip-scope-${scope}`}
        data-testid={scopeTestId}
        data-scope={scope}
      >
        {activeOrg ? "Org" : "Personal"}
      </span>
      <span data-testid={titleTestId}>{title}</span>
      {activeOrg && nameChip ? (
        <span
          className="home-title-chip home-title-chip-name"
          data-testid={orgNameTestId}
        >
          {nameChip}
        </span>
      ) : null}
    </>
  );
}
