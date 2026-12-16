import { OrgView } from "@/components/views/org-view";
import { authErrorMessage } from "@/lib/auth/auth-errors";
import { getAccountState } from "@/lib/auth/accounts";
import type { AccountOrg } from "@/lib/auth/account-types";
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

export default async function OrgPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [state, params] = await Promise.all([getAccountState(), searchParams]);
  const auth = params.auth;
  const account = state.account
    ? { ...state.account, orgs: await withOrgLogos(state.account.orgs ?? []) }
    : null;

  return (
    <OrgView
      state={{ ...state, account }}
      authError={authErrorMessage(Array.isArray(auth) ? auth[0] : auth)}
    />
  );
}
