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

/** Rank name with RSI-style star icons (filled count from seniority). */
export function RankDisplay({
  rank,
  allRanks = [],
  empty = "—",
  className,
  testId,
}: {
  rank: string | null | undefined;
  /** Other ranks in this org — used to scale stars by seniority. */
  allRanks?: string[];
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
  const filled = rankStarCount(label, allRanks);
  const total = Math.max(filled, Math.min(5, allRanks.length || filled));

  return (
    <span
      className={className ? `rank-display ${className}` : "rank-display"}
      data-testid={testId}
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
