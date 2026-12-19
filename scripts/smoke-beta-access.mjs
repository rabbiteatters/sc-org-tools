/**
 * Smoke checks for beta invite helpers + migration 019.
 * Run: node scripts/smoke-beta-access.mjs
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const migrations = readdirSync(resolve("migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
assert.ok(
  migrations.includes("019_beta_access.sql"),
  "migration 019_beta_access.sql should exist",
);

const sql = readFileSync(resolve("migrations/019_beta_access.sql"), "utf8");
assert.match(sql, /beta_invite_codes/);
assert.match(sql, /beta_access_grants/);
assert.match(sql, /max_redemptions/);

assert.ok(
  migrations.includes("020_beta_access_duration.sql"),
  "migration 020_beta_access_duration.sql should exist",
);
assert.ok(
  migrations.includes("021_beta_access_renew.sql"),
  "migration 021_beta_access_renew.sql should exist",
);
const sql021 = readFileSync(resolve("migrations/021_beta_access_renew.sql"), "utf8");
assert.match(sql021, /beta_access_renew_requests/);
assert.ok(
  existsSync(resolve("scripts/smoke-beta-invite-persist.mjs")),
  "smoke-beta-invite-persist.mjs should exist",
);
const sql020 = readFileSync(resolve("migrations/020_beta_access_duration.sql"), "utf8");
assert.match(sql020, /access_duration_seconds/);
assert.match(sql020, /expires_at/);

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeBetaCode(raw) {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function newBetaInviteCode() {
  let a = "";
  let b = "";
  for (let i = 0; i < 4; i += 1) {
    a += CODE_ALPHABET[i % CODE_ALPHABET.length];
    b += CODE_ALPHABET[(i + 3) % CODE_ALPHABET.length];
  }
  return `BETA-${a}-${b}`;
}

assert.equal(normalizeBetaCode("  beta-ab12-cd34  "), "BETA-AB12-CD34");
assert.match(newBetaInviteCode(), /^BETA-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

const home = readFileSync(resolve("src/lib/tool-pages/home.tsx"), "utf8");
assert.match(home, /home-scope-chip/);
assert.match(home, /home-org-name-chip/);
assert.match(home, /ViewScopeTitle/);
assert.match(home, /orgDisplayName/);
const globalsCss = readFileSync(resolve("src/app/globals.css"), "utf8");
assert.match(globalsCss, /--home-chip-font-size/);
assert.match(globalsCss, /--home-chip-height/);
assert.match(globalsCss, /home-title-chip-name/);
assert.match(globalsCss, /\.view-scope-title/);
const scopeTitle = readFileSync(resolve("src/components/view-scope-title.tsx"), "utf8");
assert.match(scopeTitle, /home-title-chip-scope-/);
assert.match(scopeTitle, /home-title-chip-name/);
for (const file of [
  "src/components/views/mining-view.tsx",
  "src/components/views/storage-view.tsx",
  "src/components/views/craft-view.tsx",
  "src/components/views/catalog-view.tsx",
  "src/components/views/rep-view.tsx",
  "src/components/views/org-view.tsx",
  "src/components/views/org-hub-view.tsx",
  "src/components/org-manage-view.tsx",
]) {
  assert.match(
    readFileSync(resolve(file), "utf8"),
    /ViewScopeTitle/,
    `${file} should use ViewScopeTitle`,
  );
}
assert.doesNotMatch(home, /Welcome back/);
assert.doesNotMatch(home, /Personal view/);
assert.doesNotMatch(home, /Personal Home/);
assert.doesNotMatch(home, /Org Home/);
assert.doesNotMatch(home, /Home \(\$/);

const channel = readFileSync(resolve("src/lib/channel.ts"), "utf8");
assert.match(channel, /export function betaHref/);
assert.match(channel, /export function prodHref/);

const invitePath = readFileSync(resolve("src/lib/auth/beta-invite-path.ts"), "utf8");
assert.match(invitePath, /export function betaInviteHref/);
assert.match(invitePath, /export function isBetaInvitePathname/);
assert.match(invitePath, /export function isBetaGuestAllowedPathname/);
assert.match(invitePath, /export function isBetaSignedInExemptPathname/);
assert.match(invitePath, /export function isBetaAccountPathname/);
assert.match(invitePath, /\/invite\//);
assert.match(invitePath, /\/profile/);
assert.match(invitePath, /\/settings/);
assert.match(invitePath, /isBetaAccountPathname\(stripped\)/);

function normalizeBetaCodeForSmoke(raw) {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
assert.equal(normalizeBetaCodeForSmoke("  beta-ab12-cd34  "), "BETA-AB12-CD34");
assert.equal(
  `/invite/${encodeURIComponent("BETA-AB12-CD34")}`,
  "/invite/BETA-AB12-CD34",
);

const invitePage = readFileSync(resolve("src/app/invite/[token]/page.tsx"), "utf8");
assert.match(invitePage, /redeemBetaInviteCode/);
assert.match(invitePage, /discordLogin/);
assert.match(invitePage, /betaHref/);

const gate = readFileSync(resolve("src/components/beta-access-gate.tsx"), "utf8");
assert.match(gate, /isBetaInvitePathname/);
assert.match(gate, /isBetaGuestAllowedPathname/);
assert.match(gate, /isBetaSignedInExemptPathname/);
assert.match(gate, /isBetaAccountPathname/);
assert.match(gate, /beta-guest-lock/);
assert.match(gate, /BetaAccessDeniedPopup/);
assert.match(gate, /x-sc-pathname/);
assert.match(gate, /currentDiscordId/);
assert.match(gate, /hasBetaAccess\(discordId\)/);
assert.match(gate, /getBetaAccessStanding/);

const sessionSrc = readFileSync(resolve("src/lib/auth/session.ts"), "utf8");
assert.match(sessionSrc, /PROD_SESSION_COOKIE/);
assert.match(sessionSrc, /sc_session/);
assert.match(sessionSrc, /path: "\/"/);

const ownerSrc = readFileSync(resolve("src/lib/auth/app-owner.ts"), "utf8");
assert.match(ownerSrc, /String\(discordId\) === APP_OWNER_DISCORD_ID/);

const deniedDialog = readFileSync(
  resolve("src/components/beta-access-denied-dialog.tsx"),
  "utf8",
);
assert.match(deniedDialog, /beta-access-denied-dialog/);
assert.match(deniedDialog, /You don.t have access to the beta build/);
assert.match(deniedDialog, /Ask an admin for an invite/);
assert.match(deniedDialog, /BetaAccessPromptButton/);
assert.match(deniedDialog, /redeemBetaCodeAction/);
assert.match(deniedDialog, /requestBetaRenewAction/);
assert.match(deniedDialog, /Request renew/);

const settingsView = readFileSync(
  resolve("src/components/views/settings-view.tsx"),
  "utf8",
);
assert.match(settingsView, /BetaAccessPromptButton/);
assert.match(settingsView, /settings-channel-locked/);
assert.match(deniedDialog, /settings-channel-beta-locked/);

const landing = readFileSync(resolve("src/components/landing-page.tsx"), "utf8");
assert.match(landing, /isBetaChannel/);
assert.match(landing, /Beta — invite only/);
assert.match(landing, /landing-beta-invite-hint/);
// Beta SignInGate must not offer temp login / guest preview.
assert.match(landing, /Preview and temporary accounts are disabled/);

const middleware = readFileSync(resolve("src/middleware.ts"), "utf8");
assert.match(middleware, /x-sc-pathname/);
assert.match(middleware, /invite/);
assert.match(middleware, /\/api\/auth\//);

const ownerPanel = readFileSync(resolve("src/components/beta-access-panel.tsx"), "utf8");
assert.match(ownerPanel, /beta-copy-invite-link/);
assert.match(ownerPanel, /betaInviteHref/);
assert.match(ownerPanel, /Copy link/);
assert.match(ownerPanel, /beta-create-duration/);
assert.match(ownerPanel, /BETA_ACCESS_DURATION_PRESETS/);
assert.match(ownerPanel, /formatAccessDuration/);
assert.match(ownerPanel, /beta-access-duration/);
assert.match(ownerPanel, /beta-access-revoked/);
assert.match(ownerPanel, /beta-request-renew/);
assert.match(ownerPanel, /beta-approve-renew/);
assert.doesNotMatch(ownerPanel, /invite\.revokedAt\s*\?\s*"Revoked"/);

const durationLib = readFileSync(
  resolve("src/lib/auth/beta-access-duration.ts"),
  "utf8",
);
assert.match(durationLib, /BETA_ACCESS_DURATION_PRESETS/);
assert.match(durationLib, /formatAccessDuration/);

const betaLib = readFileSync(resolve("src/lib/auth/beta-access.ts"), "utf8");
assert.match(betaLib, /access_duration_seconds/);
assert.match(betaLib, /expires_at/);
assert.match(betaLib, /expires_at is null or expires_at > now/);
assert.match(betaLib, /sharedSql/);
assert.match(betaLib, /where revoked_at is null/);
assert.match(betaLib, /requestBetaAccessRenew/);
assert.match(betaLib, /approveBetaAccessRenew/);
assert.match(betaLib, /invite_code_id = \$1/);
assert.ok(
  existsSync(resolve("scripts/smoke-shared-identity-db.mjs")),
  "smoke-shared-identity-db.mjs should exist",
);

const reserved = readFileSync(resolve("src/lib/app-paths.ts"), "utf8");
assert.match(reserved, /"invite"/);

const buildInfo = readFileSync(resolve("src/lib/build-info.ts"), "utf8");
assert.match(buildInfo, /NEXT_PUBLIC_BUILD_SHA/);
assert.match(buildInfo, /buildIdLabel/);
const footer = readFileSync(resolve("src/components/site-footer.tsx"), "utf8");
assert.match(footer, /BuildIdBadge/);
const banner = readFileSync(resolve("src/components/beta-banner.tsx"), "utf8");
assert.match(banner, /beta-banner-build/);
assert.match(banner, /buildSha/);

const viewOrg = readFileSync(resolve("src/components/view-org-control.tsx"), "utf8");
assert.match(viewOrg, /-None-/);
assert.match(viewOrg, /view-org-control/);
assert.match(viewOrg, /top-org-selector/);
const siteNav = readFileSync(resolve("src/components/site-nav.tsx"), "utf8");
assert.match(siteNav, /ViewOrgControl/);
assert.doesNotMatch(siteNav, /ViewModeToggle/);
assert.doesNotMatch(siteNav, /OrgSelector/);

console.log("smoke-beta-access: ok");
