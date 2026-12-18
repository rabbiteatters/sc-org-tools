import { AccountView } from "@/components/views/account-view";
import { authErrorMessage } from "@/lib/auth/auth-errors";
import { getAccountState } from "@/lib/auth/accounts";
import {
  listActiveBetaGrants,
  listBetaInviteCodes,
  type BetaAccessGrant,
  type BetaInviteCode,
} from "@/lib/auth/beta-access";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [state, params] = await Promise.all([getAccountState(), searchParams]);
  const auth = params.auth;
  const owner = Boolean(state.account?.isAppOwner);
  let betaInvites: BetaInviteCode[] = [];
  let betaGrants: BetaAccessGrant[] = [];
  if (owner) {
    // Don't let owner invite listing (e.g. pending migration) blank the whole Profile.
    try {
      [betaInvites, betaGrants] = await Promise.all([
        listBetaInviteCodes(),
        listActiveBetaGrants(),
      ]);
    } catch {
      betaInvites = [];
      betaGrants = [];
    }
  }
  return (
    <AccountView
      state={state}
      authError={authErrorMessage(Array.isArray(auth) ? auth[0] : auth)}
      betaInvites={betaInvites}
      betaGrants={betaGrants}
    />
  );
}
