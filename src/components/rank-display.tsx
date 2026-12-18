import { rankNameKey, rankStarCount } from "@/lib/auth/org-permissions";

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

/** Always five slots so star columns (and the following name) stay aligned. */
const RANK_STAR_SLOTS = 5;

/** Rank name with RSI-style star icons (filled count from RSI level when known). */
export function RankDisplay({
  rank,
  allRanks = [],
  rankLevel,
  rankLevels = {},
  empty = "—",
  className,
  testId,
  /** Stars above the name (header control); keeps empty state the same height. */
  stacked = false,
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
  stacked?: boolean;
}) {
  const label = rank?.trim() || null;
  const key = label ? rankNameKey(label) : "";
  const fromProp =
    typeof rankLevel === "number" && Number.isFinite(rankLevel)
      ? Math.max(0, Math.min(5, Math.round(rankLevel)))
      : null;
  const fromMap =
    label &&
    fromProp == null &&
    Object.prototype.hasOwnProperty.call(rankLevels, key)
      ? rankLevels[key]
      : null;
  const filled = !label
    ? 0
    : fromProp ??
      (typeof fromMap === "number" && Number.isFinite(fromMap)
        ? Math.max(0, Math.min(5, Math.round(fromMap)))
        : rankStarCount(label, allRanks, rankLevels));

  if (!label && !stacked) {
    return (
      <span className={className} data-testid={testId}>
        {empty}
      </span>
    );
  }

  return (
    <span
      className={
        [
          "rank-display",
          stacked ? "rank-display-stacked" : null,
          className,
        ]
          .filter(Boolean)
          .join(" ")
      }
      data-testid={testId}
      data-rank-level={filled}
      title={label ?? undefined}
    >
      <span className="rank-stars" aria-hidden="true">
        {Array.from({ length: RANK_STAR_SLOTS }, (_, index) => (
          <RankStar key={index} filled={index < filled} />
        ))}
      </span>
      <span className="rank-display-name">{label ?? empty}</span>
    </span>
  );
}
