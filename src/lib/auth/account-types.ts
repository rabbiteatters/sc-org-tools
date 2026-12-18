/** Client-safe shapes for the account page, the nav menu and storage gating. */

export type OrgStatus =
  | "member"
  | "not_member"
  | "hidden"
  | "not_found";

export type AccountOrg = {
  sid: string;
  name: string | null;
  rank: string | null;
  main: boolean;
  /** This SID is configured for this app deployment. */
  configured: boolean;
};

export type AccountView = {
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  guildMember: boolean;
  rsiHandle: string | null;
  handleVerified: boolean;
  /** Only present while a code is waiting to be pasted into the RSI bio. */
  verificationCode: string | null;
  orgMember: boolean;
  orgStatus: OrgStatus | null;
  orgRank: string | null;
  orgCheckedAt: string | null;
  /** The last check is older than the trusted window. */
  orgStale: boolean;
  /** Orgs from the public RSI organizations page (when known). */
  orgs?: AccountOrg[];
};

export type AccountState = {
  /** Discord login is configured on this server. */
  enabled: boolean;
  /** Env vars still missing when login is off. */
  missing: string[];
  guildRequired: boolean;
  orgSid: string | null;
  account: AccountView | null;
  /** Static preview: values below are an illustrative demo, not a real login. */
  demo?: boolean;
  /** Preview: last RSI organisations fetch failed. */
  orgsError?: string | null;
  /** Preview: organisations are still loading from RSI. */
  orgsLoading?: boolean;
};

export type HoldingAccess = {
  canManage: boolean;
  /** Why holder / share controls are locked. Null when allowed. */
  reason: string | null;
};

export const OPEN_ACCESS: HoldingAccess = { canManage: true, reason: null };

export const DEMO_ACCOUNT: AccountView = {
  discordId: "demo",
  username: "demo-pilot",
  globalName: "Demo Pilot",
  avatarUrl: null,
  guildMember: true,
  rsiHandle: "Demo_Pilot",
  handleVerified: true,
  verificationCode: null,
  orgMember: true,
  orgStatus: "member",
  orgRank: "Member",
  orgCheckedAt: "2026-01-01T00:00:00.000Z",
  orgStale: false,
  orgs: [
    {
      sid: "DEMO",
      name: "Demo Organization",
      rank: "Member",
      main: true,
      configured: true,
    },
    {
      sid: "TEST",
      name: "TEST Squadron",
      rank: "Cadet",
      main: false,
      configured: false,
    },
    {
      sid: "CORP",
      name: "The Corporation",
      rank: "Junior Associate",
      main: false,
      configured: false,
    },
  ],
};
