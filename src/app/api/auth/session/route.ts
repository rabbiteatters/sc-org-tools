import { getAccountState } from "@/lib/auth/accounts";

export const dynamic = "force-dynamic";

/** Light session summary for the nav menu and org selector. No codes, no Discord tokens. */
export async function GET() {
  const state = await getAccountState();
  const account = state.account;
  return Response.json(
    {
      enabled: state.enabled,
      user: account
        ? {
            // username kept for older clients; UI displays rsiHandle when set.
            username: account.rsiHandle ?? account.globalName ?? account.username,
            avatarUrl: account.avatarUrl,
            rsiAvatarUrl: account.rsiAvatarUrl ?? null,
            avatarSource: account.avatarSource ?? "rsi",
            rsiHandle: account.rsiHandle,
            handleVerified: account.handleVerified,
            orgMember: account.orgMember,
            selectedOrgSid: account.selectedOrgSid ?? null,
            orgs: account.orgs ?? [],
            isAppOwner: Boolean(account.isAppOwner),
            betaAccess: Boolean(account.betaAccess),
            betaAccessRevoked: Boolean(account.betaAccessRevoked),
            betaRenewRequested: Boolean(account.betaRenewRequested),
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
