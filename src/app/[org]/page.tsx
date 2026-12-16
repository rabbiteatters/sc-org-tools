import { OrgHubView } from "@/components/views/org-hub-view";
import { getAccountState } from "@/lib/auth/accounts";
import { getAppOrg } from "@/lib/auth/orgs";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";

export const dynamic = "force-dynamic";

/** `/{ORG}` — organisation hub with details and tool links. */
export default async function OrgIndexPage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;

  const [appOrg, state] = await Promise.all([getAppOrg(gate.sid), getAccountState()]);
  const membership = state.account?.orgs?.find(
    (org) => org.sid.toUpperCase() === gate.sid,
  );

  return (
    <OrgHubView
      details={{
        sid: gate.sid,
        name: appOrg?.name ?? membership?.name ?? null,
        rank: membership?.rank ?? state.account?.orgRank ?? null,
        main: membership?.main ?? false,
        configured: Boolean(appOrg),
        memberCount: appOrg?.memberCount ?? null,
        initializedAt: appOrg?.initializedAt ?? null,
      }}
      membership={membership}
    />
  );
}
