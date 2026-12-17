import { OrgHubView, mapHubMembers } from "@/components/views/org-hub-view";
import { getAccountState, verifiedRsiHandles } from "@/lib/auth/accounts";
import { isAppOwner } from "@/lib/auth/app-owner";
import {
  rankLevelsFromMembers,
  sortRanksByLevel,
} from "@/lib/auth/org-permissions";
import { getAppOrg } from "@/lib/auth/orgs";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { fetchOrgHub } from "@/lib/rsi/client";

export const dynamic = "force-dynamic";

/** `/{ORG}` — organisation hub with RSI details, members, and tool links. */
export default async function OrgIndexPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;

  const [appOrg, state, hub] = await Promise.all([
    getAppOrg(gate.sid),
    getAccountState(),
    fetchOrgHub(gate.sid),
  ]);

  const membership = state.account?.orgs?.find(
    (org) => org.sid.toUpperCase() === gate.sid,
  );

  const rsiMembers = hub.members.filter((member) => !member.hidden && member.nick);
  const verified = await verifiedRsiHandles(rsiMembers.map((member) => member.nick));
  const members = mapHubMembers(rsiMembers, verified);
  const rankLevels = rankLevelsFromMembers(rsiMembers);
  const ranks = sortRanksByLevel(
    [
      ...new Set(
        members
          .map((member) => member.rank?.trim())
          .filter((rank): rank is string => Boolean(rank)),
      ),
    ],
    rankLevels,
  );

  const rsiError =
    hub.pageError && hub.rosterError && hub.pageError === hub.rosterError
      ? hub.pageError
      : [hub.pageError, hub.rosterError].filter(Boolean).join(" ") || null;

  return (
    <OrgHubView
      details={{
        sid: gate.sid,
        name: hub.page?.name ?? appOrg?.name ?? membership?.name ?? null,
        rank: membership?.rank ?? state.account?.orgRank ?? null,
        main: membership?.main ?? false,
        configured: Boolean(appOrg),
        memberCount: appOrg?.memberCount ?? null,
        initializedAt: appOrg?.initializedAt ?? null,
      }}
      membership={membership}
      rsiPage={hub.page}
      rsiError={rsiError}
      members={members}
      membersTotal={hub.totalRows ?? members.length}
      ranks={ranks}
      rankLevels={rankLevels}
      cache={{
        fetchedAt: hub.fetchedAt,
        canForceReload: hub.canForceReload,
        reloadAvailableAt: hub.reloadAvailableAt,
        adminBypass: isAppOwner(state.account?.discordId),
      }}
    />
  );
}
