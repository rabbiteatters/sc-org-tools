"use client";

import { useEffect, useMemo, useState } from "react";
import { RankDisplay } from "@/components/rank-display";
import type { OrgHubMemberRow } from "@/components/views/org-hub-view";
import {
  ORG_HUB_MEMBER_PAGE_SIZES,
  ORG_HUB_MEMBER_PAGE_SIZE_KEY,
  parseOrgHubMemberPageSize,
  type OrgHubMemberPageSize,
} from "@/lib/org-hub-cache";

/** Rank filter tags + paginated member roster for the org hub. */
export function OrgHubMembers({
  members,
  membersTotal,
  ranks,
  rankLevels = {},
}: {
  members: OrgHubMemberRow[];
  membersTotal: number | null;
  ranks: string[];
  rankLevels?: Record<string, number>;
}) {
  const [activeRanks, setActiveRanks] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState<OrgHubMemberPageSize>(25);
  const [page, setPage] = useState(1);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(ORG_HUB_MEMBER_PAGE_SIZE_KEY);
      if (stored != null) setPageSize(parseOrgHubMemberPageSize(stored));
    } catch {
      /* ignore */
    }
  }, []);

  const filtered = useMemo(() => {
    if (activeRanks.length === 0) return members;
    const selected = new Set(activeRanks.map((rank) => rank.toLowerCase()));
    return members.filter((member) => {
      const rank = member.rank?.trim().toLowerCase();
      return rank ? selected.has(rank) : false;
    });
  }, [activeRanks, members]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize) || 1);
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  function toggleRank(rank: string) {
    setActiveRanks((prev) =>
      prev.includes(rank) ? prev.filter((item) => item !== rank) : [...prev, rank],
    );
    setPage(1);
  }

  function changePageSize(next: OrgHubMemberPageSize) {
    setPageSize(next);
    setPage(1);
    try {
      window.localStorage.setItem(ORG_HUB_MEMBER_PAGE_SIZE_KEY, String(next));
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      {ranks.length ? (
        <div className="org-hub-rank-filters" data-testid="org-hub-ranks">
          <p className="form-hint">Filter members by rank.</p>
          <ul className="org-hub-rank-list" role="list">
            {ranks.map((rank) => {
              const active = activeRanks.includes(rank);
              return (
                <li key={rank}>
                  <button
                    type="button"
                    className={active ? "form-filter-btn active" : "form-filter-btn"}
                    data-testid={`org-hub-rank-filter-${rank}`}
                    aria-pressed={active}
                    onClick={() => toggleRank(rank)}
                  >
                    <RankDisplay rank={rank} allRanks={ranks} rankLevels={rankLevels} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="org-hub-members-block">
        <div className="org-hub-members-toolbar">
          <p className="form-hint" data-testid="org-hub-members-summary">
            {membersTotal != null && membersTotal > members.length
              ? `Showing ${pageRows.length} of ${filtered.length} loaded (${membersTotal.toLocaleString("en-GB")} public on RSI).`
              : activeRanks.length
                ? `Showing ${pageRows.length} of ${filtered.length} filtered (${members.length} loaded).`
                : `Showing ${pageRows.length} of ${filtered.length} members.`}{" "}
            Green badge = verified account on this app.
          </p>
          <label className="org-hub-page-size">
            <span>Per page</span>
            <select
              data-testid="org-hub-page-size"
              aria-label="Members per page"
              value={pageSize}
              onChange={(event) =>
                changePageSize(parseOrgHubMemberPageSize(event.target.value))
              }
            >
              {ORG_HUB_MEMBER_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filtered.length === 0 ? (
          <p className="form-hint" data-testid="org-hub-members-empty">
            {members.length === 0
              ? "No public members loaded yet."
              : "No members match the selected ranks."}
          </p>
        ) : (
          <>
            <ul className="org-hub-member-list" data-testid="org-hub-members">
              {pageRows.map((member) => (
                <li
                  key={member.nick}
                  className="org-hub-member"
                  data-testid={`org-hub-member-${member.nick}`}
                  data-app-verified={member.appVerified ? "true" : "false"}
                >
                  <span className="org-hub-member-name">
                    <a
                      href={`https://robertsspaceindustries.com/citizens/${encodeURIComponent(member.nick)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {member.nick}
                    </a>
                    {member.appVerified ? (
                      <span
                        className="badge badge-verified"
                        data-testid={`org-hub-member-verified-${member.nick}`}
                      >
                        verified
                      </span>
                    ) : null}
                  </span>
                  <RankDisplay
                    rank={member.rank}
                    allRanks={ranks}
                    rankLevel={member.rankLevel}
                    rankLevels={rankLevels}
                    className="org-hub-member-rank"
                  />
                </li>
              ))}
            </ul>

            {totalPages > 1 ? (
              <div className="org-hub-pager" data-testid="org-hub-pager">
                <button
                  type="button"
                  className="btn-ghost"
                  data-testid="org-hub-page-prev"
                  disabled={safePage <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </button>
                <span className="form-hint" data-testid="org-hub-page-label">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-ghost"
                  data-testid="org-hub-page-next"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                >
                  Next
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
