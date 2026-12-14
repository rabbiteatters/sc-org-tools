import { AccountView } from "@/components/views/account-view";
import { authErrorMessage } from "@/lib/auth/auth-errors";
import { getAccountState } from "@/lib/auth/accounts";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [state, params] = await Promise.all([getAccountState(), searchParams]);
  const auth = params.auth;
  return (
    <AccountView
      state={state}
      authError={authErrorMessage(Array.isArray(auth) ? auth[0] : auth)}
    />
  );
}
