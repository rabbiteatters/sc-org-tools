import { OrgManageView } from "@/components/org-manage-view";
import { getAccountState } from "@/lib/auth/accounts";
import {
  canEditOrgManageConfig,
  canInitializeOrg,
  getAppOrg,
  getManageRankPermissions,
  getRankPermissions,
} from "@/lib/auth/orgs";
import { getLocations } from "@/lib/locations";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { redirect } from "next/navigation";
import { paths } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

/** `/{ORG}/manage` — config for this organisation only. */
export default async function OrgManagePage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;

  const [state, appOrg, locationsPayload] = await Promise.all([
    getAccountState(),
    getAppOrg(gate.sid),
    getLocations(),
  ]);

  if (!state.account) {
    redirect(paths.landing);
  }

  const membership = state.account.orgs?.find(
    (org) => org.sid.toUpperCase() === gate.sid,
  );
  const isMember =
    Boolean(membership) ||
    (state.account.selectedOrgSid?.toUpperCase() === gate.sid &&
      Boolean(state.account.orgMember));
  const canInit = await canInitializeOrg(state.account.discordId, gate.sid, {
    orgMember: isMember,
  });
  const canEdit = await canEditOrgManageConfig(
    state.account.discordId,
    gate.sid,
    membership?.rank ?? state.account.orgRank,
    { orgMember: isMember },
  );

  const manageRanks = appOrg
    ? await getManageRankPermissions(gate.sid)
    : { ranks: await getRankPermissions(gate.sid), rankLevels: {} as Record<string, number> };
  const rankPermissions = manageRanks.ranks.length
    ? manageRanks.ranks
    : state.account.rankPermissions;

  const account = {
    ...state.account,
    selectedOrgSid: gate.sid,
    selectedOrgInitialized: Boolean(appOrg),
    canManageRanks: canEdit,
    rankPermissions,
  };

  return (
    <OrgManageView
      orgSid={gate.sid}
      orgName={appOrg?.name ?? membership?.name ?? null}
      account={account}
      configured={Boolean(appOrg)}
      homeLocation={appOrg?.homeLocation ?? null}
      defaultRefineryLocation={appOrg?.defaultRefineryLocation ?? null}
      locations={locationsPayload.locations}
      canEdit={canEdit}
      canInit={canInit}
      rankLevels={manageRanks.rankLevels}
    />
  );
}
