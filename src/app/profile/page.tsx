import { AccountView } from "@/components/views/account-view";
import { authErrorMessage } from "@/lib/auth/auth-errors";
import { getAccountState } from "@/lib/auth/accounts";
import {
  listActiveBetaGrants,
  listBetaInviteCodes,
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
  const [betaInvites, betaGrants] = owner
    ? await Promise.all([listBetaInviteCodes(), listActiveBetaGrants()])
    : [[], []];
  return (
    <AccountView
      state={state}
      authError={authErrorMessage(Array.isArray(auth) ? auth[0] : auth)}
      betaInvites={betaInvites}
      betaGrants={betaGrants}
    />
  );
}
