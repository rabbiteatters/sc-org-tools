import { SettingsView } from "@/components/views/settings-view";
import { getAccountState } from "@/lib/auth/accounts";
import {
  listActiveBetaGrants,
  listBetaInviteCodes,
  listPendingBetaRenewRequests,
  type BetaAccessGrant,
  type BetaInviteCode,
  type BetaRenewRequest,
} from "@/lib/auth/beta-access";

export const dynamic = "force-dynamic";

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
  return (
    <SettingsView
      account={state.account}
      betaInvites={betaInvites}
      betaGrants={betaGrants}
      betaRenewRequests={betaRenewRequests}
    />
  );
}
