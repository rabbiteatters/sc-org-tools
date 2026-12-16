import { OrgView } from "@/components/views/org-view";
import { authErrorMessage } from "@/lib/auth/auth-errors";
import { getAccountState } from "@/lib/auth/accounts";

export const dynamic = "force-dynamic";

export default async function OrgPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [state, params] = await Promise.all([getAccountState(), searchParams]);
  const auth = params.auth;
  return (
    <OrgView
      state={state}
      authError={authErrorMessage(Array.isArray(auth) ? auth[0] : auth)}
    />
  );
}
