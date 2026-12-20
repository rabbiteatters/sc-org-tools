import { SettingsView } from "@/components/views/settings-view";
import type { AccountOrg } from "@/lib/auth/account-types";
import { getAccountState } from "@/lib/auth/accounts";
import {
  listActiveBetaGrants,
  listBetaInviteCodes,
  listPendingBetaRenewRequests,
  type BetaAccessGrant,
  type BetaInviteCode,
  type BetaRenewRequest,
} from "@/lib/auth/beta-access";
import { fetchOrgLogoMap } from "@/lib/rsi/client";

export const dynamic = "force-dynamic";

async function withOrgLogos(orgs: AccountOrg[]): Promise<AccountOrg[]> {
  if (!orgs.length) return orgs;
  const logos = await fetchOrgLogoMap(orgs.map((org) => org.sid));
  return orgs.map((org) => ({
    ...org,
    logoUrl: logos[org.sid.toUpperCase()] ?? org.logoUrl ?? null,
  }));
}

export default async function SettingsPage() {
  const state = await getAccountState();
  const owner = Boolean(state.account?.isAppOwner);
  let betaInvites: BetaInviteCode[] = [];
  let betaGrants: BetaAccessGrant[] = [];
  let betaRenewRequests: BetaRenewRequest[] = [];
  if (owner) {
    try {
      [betaInvites, betaGrants, betaRenewRequests] = await Promise.all([
        listBetaInviteCodes(),
        listActiveBetaGrants(),
        listPendingBetaRenewRequests(),
      ]);
    } catch {
      betaInvites = [];
      betaGrants = [];
      betaRenewRequests = [];
    }
  }
  const account = state.account
    ? { ...state.account, orgs: await withOrgLogos(state.account.orgs ?? []) }
    : null;
  return (
    <SettingsView
      account={account}
      orgsLoading={state.orgsLoading}
      orgsError={state.orgsError}
      betaInvites={betaInvites}
      betaGrants={betaGrants}
      betaRenewRequests={betaRenewRequests}
    />
  );
}
