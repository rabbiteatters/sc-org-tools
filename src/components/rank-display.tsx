import { rankStarCount } from "@/lib/auth/org-permissions";

function RankStar({ filled }: { filled: boolean }) {
  return (
    <svg
      className={filled ? "rank-star rank-star-filled" : "rank-star rank-star-empty"}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        d="M12 2.5l2.9 5.88 6.49.94-4.7 4.58 1.11 6.47L12 17.77l-5.8 3.05 1.11-6.47-4.7-4.58 6.49-.94L12 2.5z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Rank name with RSI-style star icons (filled count from RSI level when known). */
export function RankDisplay({
  rank,
  allRanks = [],
  rankLevel,
  rankLevels = {},
  empty = "—",
  className,
  testId,
}: {
  rank: string | null | undefined;
  /** Other ranks in this org — fallback when RSI levels are unknown. */
  allRanks?: string[];
  /** Explicit RSI level for this rank (0–5). */
  rankLevel?: number | null;
  /** Map of lowercased rank name → RSI level from scraped members. */
  rankLevels?: Record<string, number>;
  empty?: string;
  className?: string;
  testId?: string;
}) {
  const label = rank?.trim() || null;
  if (!label) {
    return (
      <span className={className} data-testid={testId}>
        {empty}
      </span>
    );
  }

  const fromProp =
    typeof rankLevel === "number" && Number.isFinite(rankLevel)
      ? Math.max(0, Math.min(5, Math.round(rankLevel)))
      : null;
  const filled =
    fromProp ?? rankStarCount(label, allRanks, rankLevels);
  const hasRsiLevel =
    fromProp != null ||
    Object.prototype.hasOwnProperty.call(rankLevels, label.toLowerCase());
  // RSI always draws five star slots; heuristic fallback keeps a tighter row.
  const total = hasRsiLevel
    ? 5
    : Math.max(filled, Math.min(5, allRanks.length || filled));

  return (
    <span
      className={className ? `rank-display ${className}` : "rank-display"}
      data-testid={testId}
      data-rank-level={filled}
      title={label}
    >
      <span className="rank-stars" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <RankStar key={index} filled={index < filled} />
        ))}
      </span>
      <span className="rank-display-name">{label}</span>
    </span>
  );
}
