"use client";

import { useMemo, useState } from "react";
import { RankDisplay } from "@/components/rank-display";
import type { OrgHubMemberRow } from "@/components/views/org-hub-view";

/** Rank filter tags + member roster for the org hub. */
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

  const filtered = useMemo(() => {
    if (activeRanks.length === 0) return members;
    const selected = new Set(activeRanks.map((rank) => rank.toLowerCase()));
    return members.filter((member) => {
      const rank = member.rank?.trim().toLowerCase();
      return rank ? selected.has(rank) : false;
    });
  }, [activeRanks, members]);

  function toggleRank(rank: string) {
    setActiveRanks((prev) =>
      prev.includes(rank) ? prev.filter((item) => item !== rank) : [...prev, rank],
    );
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
        <p className="form-hint">
          {membersTotal != null && membersTotal > members.length
            ? `Showing ${filtered.length} of ${members.length} loaded (${membersTotal.toLocaleString("en-GB")} public on RSI).`
            : activeRanks.length
              ? `Showing ${filtered.length} of ${members.length} members.`
              : "Public members from RSI. Green badge = verified account on this app."}
        </p>
        {filtered.length === 0 ? (
          <p className="form-hint" data-testid="org-hub-members-empty">
            {members.length === 0
              ? "No public members loaded yet."
              : "No members match the selected ranks."}
          </p>
        ) : (
          <ul className="org-hub-member-list" data-testid="org-hub-members">
            {filtered.map((member) => (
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
        )}
      </div>
    </>
  );
}
