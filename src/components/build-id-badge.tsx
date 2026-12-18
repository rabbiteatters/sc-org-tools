import { buildChannelLabel, buildIdLabel, buildSha } from "@/lib/build-info";

/**
 * Unobtrusive footer stamp so testers can confirm which tip is live.
 * Updates every publish because NEXT_PUBLIC_BUILD_SHA is set at build time.
 */
export function BuildIdBadge() {
  const sha = buildSha();
  const channel = buildChannelLabel();
  const label = buildIdLabel();

  return (
    <p
      className="build-id-badge"
      data-testid="build-id"
      data-channel={channel}
      data-sha={sha}
      title={`App build ${label}`}
    >
      <span className="build-id-label">Build</span>{" "}
      <span className="build-id-value">{label}</span>
    </p>
  );
}
