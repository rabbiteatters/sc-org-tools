/**
 * Smoke checks for beta invite helpers + migration 019.
 * Run: node scripts/smoke-beta-access.mjs
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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
assert.match(home, /home-title-chip/);
assert.match(home, /orgDisplayName/);
assert.doesNotMatch(home, /Welcome back/);
assert.doesNotMatch(home, /Personal view/);
assert.doesNotMatch(home, /Personal Home/);
assert.doesNotMatch(home, /Org Home/);
assert.doesNotMatch(home, /Home \(\$/);

const channel = readFileSync(resolve("src/lib/channel.ts"), "utf8");
assert.match(channel, /export function betaHref/);
assert.match(channel, /export function prodHref/);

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
