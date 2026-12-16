"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { searchOrgsAction } from "@/app/account-actions";
import { RankDisplay } from "@/components/rank-display";
import type { AccountOrg } from "@/lib/auth/account-types";
import type { OrgSearchHit } from "@/lib/auth/org-access";
import { orgPath } from "@/lib/app-paths";

type BriefOrg = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  member: boolean;
  configured: boolean;
  memberCount: number | null;
  logoUrl: string | null;
};

function toBrief(org: AccountOrg): BriefOrg {
  return {
    sid: org.sid.toUpperCase(),
    name: org.name,
    rank: org.rank,
    main: org.main,
    member: true,
    configured: org.configured,
    memberCount: null,
    logoUrl: org.logoUrl ?? null,
  };
}

function hitToBrief(hit: OrgSearchHit): BriefOrg {
  return {
    sid: hit.sid.toUpperCase(),
    name: hit.name,
    rank: hit.rank,
    main: hit.main,
    member: hit.member,
    configured: hit.configured,
    memberCount: hit.memberCount,
    logoUrl: hit.logoUrl ?? null,
  };
}

function OrgLogo({
  org,
  className,
}: {
  org: BriefOrg;
  className?: string;
}) {
  if (org.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={className ? `org-brief-logo ${className}` : "org-brief-logo"}
        src={org.logoUrl}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      className={
        className ? `org-brief-logo org-brief-logo-fallback ${className}` : "org-brief-logo org-brief-logo-fallback"
      }
      aria-hidden="true"
    >
      {org.sid.slice(0, 2)}
    </span>
  );
}

function OrgBriefCard({
  org,
  selected,
  onSelect,
  testId,
  variant = "row",
}: {
  org: BriefOrg;
  selected?: boolean;
  onSelect?: () => void;
  testId: string;
  /** `rail` = compact horizontal membership cards. */
  variant?: "row" | "rail";
}) {
  const compact = variant === "rail";
  const body = compact ? (
    <>
      <OrgLogo org={org} className="org-rail-logo" />
      <span className="org-rail-sid account-org-sid">{org.sid}</span>
      <span className="org-rail-name">{org.name ?? org.sid}</span>
      <span className="org-rail-badges">
        {org.main ? <span className="badge">Main</span> : null}
        {org.configured ? (
          <span className="badge badge-accent">Set up</span>
        ) : (
          <span className="badge">Not set up</span>
        )}
      </span>
      {org.rank ? <RankDisplay rank={org.rank} className="account-org-rank org-rail-rank" /> : null}
    </>
  ) : (
    <>
      <span className="org-brief-row-head">
        <OrgLogo org={org} />
        <span className="account-org-name">
          {org.name ?? org.sid}
          {org.main ? <span className="badge">Main</span> : null}
          {org.configured ? (
            <span className="badge badge-accent">
              Set up
              {org.memberCount != null ? ` · ${org.memberCount}` : ""}
            </span>
          ) : (
            <span className="badge">Not set up</span>
          )}
          {org.member ? (
            <span className="badge badge-accent">Your org</span>
          ) : (
            <span className="badge">Not a member</span>
          )}
        </span>
      </span>
      <span className="account-org-meta">
        <span className="account-org-sid">{org.sid}</span>
        {org.rank ? <RankDisplay rank={org.rank} className="account-org-rank" /> : null}
      </span>
    </>
  );

  const classes = [
    "org-brief-card",
    compact ? "org-rail-card" : "account-org",
    !org.configured && !compact ? "account-org-muted" : null,
    !org.configured && compact ? "is-unset" : null,
    selected ? "is-selected" : null,
  ]
    .filter(Boolean)
    .join(" ");

  if (onSelect) {
    return (
      <li
        className={classes}
        data-configured={org.configured ? "true" : "false"}
        data-member={org.member ? "true" : "false"}
        data-selected={selected ? "true" : "false"}
        data-testid={testId}
      >
        <button type="button" className="org-brief-card-btn" onClick={onSelect}>
          {body}
        </button>
      </li>
    );
  }

  return (
    <li
      className={classes}
      data-configured={org.configured ? "true" : "false"}
      data-member={org.member ? "true" : "false"}
      data-testid={testId}
    >
      {body}
    </li>
  );
}

function OrgConfirmCard({
  org,
  onCancel,
}: {
  org: BriefOrg;
  onCancel: () => void;
}) {
  return (
    <div className="org-confirm-card" data-testid="org-confirm-card" data-org={org.sid}>
      <p className="org-confirm-lead">Open this organisation?</p>
      <div className="org-confirm-summary">
        <p className="org-confirm-name">
          <OrgLogo org={org} className="org-confirm-logo" />
          <span>{org.name ?? org.sid}</span>
          <span className="account-org-sid">{org.sid}</span>
        </p>
        <p className="org-confirm-meta">
          {org.member ? "You are a member" : "Not on your RSI org list"}
          {org.configured ? " · Set up in this app" : " · Not set up yet"}
          {org.rank ? (
            <>
              {" · "}
              <RankDisplay rank={org.rank} className="account-org-rank" />
            </>
          ) : null}
        </p>
      </div>
      <div className="form-actions">
        <Link
          href={orgPath(org.sid, "org")}
          className="btn-primary"
          data-testid={`org-open-${org.sid}`}
        >
          Open organisation
        </Link>
        <button type="button" className="btn-ghost" onClick={onCancel} data-testid="org-confirm-cancel">
          Cancel
        </button>
      </div>
    </div>
  );
}

export function OrgSearch({
  memberships = [],
}: {
  /** Orgs from the viewer’s RSI list (shown above search). */
  memberships?: AccountOrg[];
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<OrgSearchHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [pendingOrg, setPendingOrg] = useState<BriefOrg | null>(null);

  const yours = useMemo(
    () =>
      memberships
        .filter((org) => org.sid?.trim())
        .map(toBrief)
        .sort((a, b) => {
          if (a.main !== b.main) return a.main ? -1 : 1;
          return (a.name ?? a.sid).localeCompare(b.name ?? b.sid);
        }),
    [memberships],
  );

  function runSearch(value: string) {
    setQuery(value);
    setPendingOrg(null);
    if (!value.trim()) {
      setHits(null);
      setError(null);
      return;
    }
    startTransition(async () => {
      const result = await searchOrgsAction(value);
      if (!result.ok) {
        setError(result.error);
        setHits([]);
        return;
      }
      setError(null);
      setHits(result.hits);
    });
  }

  return (
    <div className="org-search" data-testid="org-search">
      {yours.length ? (
        <section className="org-memberships" data-testid="org-memberships">
          <h3 className="account-orgs-title">Your organisations</h3>
          <p className="form-hint">Select a card to confirm before opening.</p>
          <ul className="org-membership-rail" role="list">
            {yours.map((org) => (
              <OrgBriefCard
                key={org.sid}
                org={org}
                variant="rail"
                selected={pendingOrg?.sid === org.sid}
                onSelect={() => setPendingOrg(org)}
                testId={`org-membership-${org.sid}`}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {pendingOrg ? (
        <OrgConfirmCard org={pendingOrg} onCancel={() => setPendingOrg(null)} />
      ) : null}

      <label className="field">
        <span>Search organisations</span>
        <input
          type="search"
          value={query}
          onChange={(event) => runSearch(event.target.value)}
          placeholder="SID or name…"
          autoComplete="off"
          data-testid="org-search-input"
        />
      </label>
      {pending ? <p className="form-hint">Searching…</p> : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {hits ? (
        hits.length === 0 ? (
          <p className="form-hint" data-testid="org-search-empty">
            No organisations matched “{query.trim()}”.
          </p>
        ) : (
          <ul className="account-org-list org-search-results org-brief-list" data-testid="org-search-results">
            {hits.map((hit) => {
              const org = hitToBrief(hit);
              return (
                <OrgBriefCard
                  key={org.sid}
                  org={org}
                  selected={pendingOrg?.sid === org.sid}
                  onSelect={() => setPendingOrg(org)}
                  testId={`org-search-hit-${org.sid}`}
                />
              );
            })}
          </ul>
        )
      ) : (
        <p className="form-hint">
          Search by SID or name. Pick a brief card, then confirm before opening the full org view.
        </p>
      )}
    </div>
  );
}
