import { OrgManageView } from "@/components/org-manage-view";
import { getAccountState } from "@/lib/auth/accounts";
import { getOrgHomeLayout } from "@/lib/auth/home-layouts";
import { listOrgAnnouncements } from "@/lib/auth/org-announcements";
import {
  canEditOrgHomepage,
  canEditOrgManageConfig,
  canInitializeOrg,
  getAppOrg,
  getManageRankPermissions,
  getRankPermissions,
} from "@/lib/auth/orgs";
import { defaultHomeLayout } from "@/lib/home-widgets";
import { getLocations } from "@/lib/locations";
import { gateOrgRoute, type OrgRouteParams } from "@/lib/org-route";
import { redirect } from "next/navigation";
import { paths } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

/** `/{ORG}/manage` — config for this organisation only. */
export default async function OrgManagePage({ params }: { params: OrgRouteParams }) {
  const gate = await gateOrgRoute(params);
  if ("denied" in gate) return gate.denied;

  const [state, appOrg, locationsPayload, homeLayout, announcements] = await Promise.all([
    getAccountState(),
    getAppOrg(gate.sid),
    getLocations(),
    getOrgHomeLayout(gate.sid),
    listOrgAnnouncements(gate.sid, { includeUnpublished: true }),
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
  const memberRank = membership?.rank ?? state.account.orgRank;
  const canInit = await canInitializeOrg(state.account.discordId, gate.sid, {
    orgMember: isMember,
  });
  const canEdit = await canEditOrgManageConfig(
    state.account.discordId,
    gate.sid,
    memberRank,
    { orgMember: isMember },
  );
  const canEditHomepage = await canEditOrgHomepage(
    state.account.discordId,
    gate.sid,
    memberRank,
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
      canEditHomepage={canEditHomepage}
      canInit={canInit}
      rankLevels={manageRanks.rankLevels}
      homeLayout={homeLayout ?? defaultHomeLayout("org")}
      announcements={announcements}
    />
  );
}
