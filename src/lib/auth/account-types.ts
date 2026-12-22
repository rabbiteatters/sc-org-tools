/** Client-safe shapes for the account page, the nav menu and storage gating. */

import type { RankPermissionRow } from "./org-permissions";
import type { AvatarSource, ProfileVisibility, ProfileVisibleFields } from "./profile-prefs";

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
  /** This SID is configured for this app deployment or initialized in-app. */
  configured: boolean;
  /** Present on the last successful RSI org-list refresh. */
  active?: boolean;
  /** Public RSI org logo when fetched from `/orgs/{SID}`. */
  logoUrl?: string | null;
};

export type AccountView = {
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  /** Public RSI citizen thumbnail when the handle is verified. */
  rsiAvatarUrl?: string | null;
  /** Chosen picture: RSI citizen thumbnail or Discord avatar. */
  avatarSource?: AvatarSource;
  /** Who may open `/profile/{handle}`. */
  profileVisibility?: ProfileVisibility;
  /** Which details other viewers may see. */
  profileFields?: ProfileVisibleFields;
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
  /** User-selected active org SID (persisted on the account). */
  selectedOrgSid?: string | null;
  /** Selected/active org has been initialized in this app. */
  selectedOrgInitialized?: boolean;
  /** Highest two ranks (or app owner) may edit org-manage config for the selected org. */
  canManageRanks?: boolean;
  /** Rank permission rows when the selected org is initialized. */
  rankPermissions?: RankPermissionRow[];
  /** Member count when the selected org is initialized. */
  selectedOrgMemberCount?: number | null;
  /** Most recent Discord login (this session’s login time). */
  lastLoginAt?: string | null;
  /** Login before the current one — used for “welcome back” copy. */
  previousLoginAt?: string | null;
  /** Temporary (password) account vs Discord-linked permanent account. */
  accountKind?: "discord" | "temporary";
  /** Hard-coded app owner Discord id — always has beta + admin. */
  isAppOwner?: boolean;
  /** May use the beta channel (owner or redeemed invite). */
  betaAccess?: boolean;
  /** This user's invite (or grant from that invite) was revoked. */
  betaAccessRevoked?: boolean;
  /** A renew request is waiting for the owner. */
  betaRenewRequested?: boolean;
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
  avatarSource: "rsi",
  profileVisibility: "private",
  profileFields: { picture: true, handle: true, orgs: true, discord: false },
  guildMember: true,
  rsiHandle: "Demo_Pilot",
  handleVerified: true,
  verificationCode: null,
  orgMember: true,
  orgStatus: "member",
  orgRank: "Member",
  orgCheckedAt: "2026-01-01T00:00:00.000Z",
  orgStale: false,
  lastLoginAt: "2026-01-15T12:00:00.000Z",
  previousLoginAt: "2026-01-01T00:00:00.000Z",
  accountKind: "discord",
  selectedOrgSid: "DEMO",
  selectedOrgInitialized: true,
  canManageRanks: false,
  selectedOrgMemberCount: 3,
  rankPermissions: [
    {
      rank: "Director",
      canManageStorage: true,
      canManageCrafts: true,
      canManageRep: true,
      canViewMembers: true,
      canManageRanks: true,
    },
    {
      rank: "Member",
      canManageStorage: true,
      canManageCrafts: true,
      canManageRep: true,
      canViewMembers: true,
      canManageRanks: false,
    },
  ],
  isAppOwner: false,
  betaAccess: false,
  betaAccessRevoked: false,
  betaRenewRequested: false,
  orgs: [
    {
      sid: "DEMO",
      name: "Demo Organization",
      rank: "Member",
      main: true,
      configured: true,
      active: true,
    },
    {
      sid: "TEST",
      name: "TEST Squadron",
      rank: "Cadet",
      main: false,
      configured: false,
      active: true,
    },
    {
      sid: "CORP",
      name: "The Corporation",
      rank: "Junior Associate",
      main: false,
      configured: false,
      active: true,
    },
  ],
};
