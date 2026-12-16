"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { searchOrgsAction } from "@/app/account-actions";
import { RankDisplay } from "@/components/rank-display";
import type { OrgSearchHit } from "@/lib/auth/org-access";
import { orgPath, paths } from "@/lib/app-paths";

export function OrgSearch({ backHref = paths.home }: { backHref?: string }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<OrgSearchHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function runSearch(value: string) {
    setQuery(value);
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
          <ul className="account-org-list org-search-results" data-testid="org-search-results">
            {hits.map((hit) => (
              <li
                key={hit.sid}
                className={
                  hit.configured ? "account-org" : "account-org account-org-muted"
                }
                data-configured={hit.configured ? "true" : "false"}
                data-member={hit.member ? "true" : "false"}
                data-testid={`org-search-hit-${hit.sid}`}
              >
                <span className="account-org-name">
                  {hit.name ?? hit.sid}
                  {hit.main ? <span className="badge">Main</span> : null}
                  {hit.configured ? (
                    <span className="badge badge-accent" data-testid={`org-setup-${hit.sid}`}>
                      Set up
                      {hit.memberCount != null ? ` · ${hit.memberCount}` : ""}
                    </span>
                  ) : (
                    <span className="badge" data-testid={`org-not-setup-${hit.sid}`}>
                      Not set up
                    </span>
                  )}
                  {hit.member ? (
                    <span className="badge badge-accent">Your org</span>
                  ) : (
                    <span className="badge">Not a member</span>
                  )}
                </span>
                <span className="account-org-meta">
                  <span className="account-org-sid">{hit.sid}</span>
                  {hit.rank ? (
                    <RankDisplay rank={hit.rank} className="account-org-rank" />
                  ) : null}
                  {hit.member ? (
                    <Link
                      href={orgPath(hit.sid, "home")}
                      className="btn-ghost"
                      data-testid={`org-open-${hit.sid}`}
                    >
                      Open
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <p className="form-hint">
          Search by SID or name. Results show whether each org is already set up in this app.
        </p>
      )}
    </div>
  );
}
