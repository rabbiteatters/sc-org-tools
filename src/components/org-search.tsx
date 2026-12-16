"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { searchOrgsAction } from "@/app/account-actions";
import { RankDisplay } from "@/components/rank-display";
import type { AccountOrg } from "@/lib/auth/account-types";
import type { OrgSearchHit } from "@/lib/auth/org-access";
import { orgPath, paths } from "@/lib/app-paths";

type BriefOrg = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  member: boolean;
  configured: boolean;
  memberCount: number | null;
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
  };
}

function OrgBriefCard({
  org,
  selected,
  onSelect,
  testId,
}: {
  org: BriefOrg;
  selected?: boolean;
  onSelect?: () => void;
  testId: string;
}) {
  const body = (
    <>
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
      <span className="account-org-meta">
        <span className="account-org-sid">{org.sid}</span>
        {org.rank ? <RankDisplay rank={org.rank} className="account-org-rank" /> : null}
      </span>
    </>
  );

  if (onSelect) {
    return (
      <li
        className={
          org.configured
            ? selected
              ? "account-org org-brief-card is-selected"
              : "account-org org-brief-card"
            : selected
              ? "account-org account-org-muted org-brief-card is-selected"
              : "account-org account-org-muted org-brief-card"
        }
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
      className={
        org.configured ? "account-org org-brief-card" : "account-org account-org-muted org-brief-card"
      }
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
          {org.name ?? org.sid}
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
  backHref = paths.home,
  memberships = [],
}: {
  backHref?: string;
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
      <div className="form-actions org-search-back">
        <Link href={backHref} className="btn-ghost" data-testid="org-search-back">
          Back
        </Link>
      </div>

      {yours.length ? (
        <section className="org-memberships" data-testid="org-memberships">
          <h3 className="account-orgs-title">Your organisations</h3>
          <p className="form-hint">Brief cards for orgs on your RSI list. Select one to confirm before opening.</p>
          <ul className="account-org-list org-brief-list">
            {yours.map((org) => (
              <OrgBriefCard
                key={org.sid}
                org={org}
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
