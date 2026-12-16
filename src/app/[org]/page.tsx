import { OrgHubView, mapHubMembers } from "@/components/views/org-hub-view";
import { getAccountState, verifiedRsiHandles } from "@/lib/auth/accounts";
import { getAppOrg } from "@/lib/auth/orgs";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { fetchOrgMembersPreview, fetchOrgPage } from "@/lib/rsi/client";

export const dynamic = "force-dynamic";

/** `/{ORG}` — organisation hub with RSI details, members, and tool links. */
export default async function OrgIndexPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;

  const [appOrg, state, rsiPageResult, rosterResult] = await Promise.all([
    getAppOrg(gate.sid),
    getAccountState(),
    fetchOrgPage(gate.sid),
    fetchOrgMembersPreview(gate.sid),
  ]);

  const membership = state.account?.orgs?.find(
    (org) => org.sid.toUpperCase() === gate.sid,
  );
  const isMember = Boolean(
    membership ||
      (state.account?.orgMember &&
        state.account.selectedOrgSid?.toUpperCase() === gate.sid),
  );

  const rsiMembers = rosterResult.ok
    ? rosterResult.value.members.filter((member) => !member.hidden && member.nick)
    : [];
  const verified = await verifiedRsiHandles(rsiMembers.map((member) => member.nick));
  const members = mapHubMembers(rsiMembers, verified);
  const ranks = [
    ...new Set(
      members
        .map((member) => member.rank?.trim())
        .filter((rank): rank is string => Boolean(rank)),
    ),
  ].sort((a, b) => a.localeCompare(b));

  return (
    <OrgHubView
      details={{
        sid: gate.sid,
        name: rsiPageResult.ok
          ? rsiPageResult.value.name
          : appOrg?.name ?? membership?.name ?? null,
        rank: membership?.rank ?? state.account?.orgRank ?? null,
        main: membership?.main ?? false,
        configured: Boolean(appOrg),
        memberCount: appOrg?.memberCount ?? null,
        initializedAt: appOrg?.initializedAt ?? null,
      }}
      membership={membership}
      canInit={isMember && !appOrg && Boolean(state.account?.handleVerified)}
      rsiPage={rsiPageResult.ok ? rsiPageResult.value : null}
      rsiError={rsiPageResult.ok ? null : rsiPageResult.message}
      members={members}
      membersTotal={
        rosterResult.ok
          ? rosterResult.value.totalRows ?? members.length
          : null
      }
      ranks={ranks}
    />
  );
}
