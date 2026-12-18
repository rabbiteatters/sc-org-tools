/**
 * Offline checks for org membership verification: RSI HTML parsers, session
 * tokens, the rate limiter and migration 010 (one handle per Discord account
 * and per handle, case-insensitive).
 * Usage: node scripts/smoke-rsi.mjs
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { takeToken } from "../src/lib/rate-limit.ts";
import {
  HANDLE_PATTERN,
  looksBlocked,
  parseOrgMembers,
  parseOrgPage,
  parseOrgRankCatalog,
  parseOrganizations,
  parseProfile,
  parseRankStarLevel,
  rankLevelFromFilterIndex,
} from "../src/lib/rsi/parse.ts";
import { createSessionToken, readSessionToken } from "../src/lib/auth/token.ts";
import { APP_OWNER_DISCORD_ID, isAppOwner } from "../src/lib/auth/app-owner.ts";
import {
  defaultPermissionsForRank,
  isLeaderRankName,
  isTopTwoOrgRank,
  mergeRankPermissionRows,
  rankLevelsFromMembers,
  rankStarCount,
  sortRanksByHierarchy,
  sortRanksByLevel,
} from "../src/lib/auth/org-permissions.ts";
import {
  membersHtml,
  orgPageHtml,
  organizationsHtml,
  profileHtml,
} from "./rsi-fixtures.mjs";

// Profile: public main org, bio with entities and markup.
{
  const p = parseProfile(
    profileHtml({
      handle: "Pilot_One",
      bio: "Hello &amp; <b>welcome</b> SCORG-ABCD2345 fly safe",
      mainOrg: { sid: "TESTORG", name: "Test Org", rank: "Captain" },
    }),
  );
  assert.equal(p.handle, "Pilot_One");
  assert.match(p.bio, /SCORG-ABCD2345/);
  assert.match(p.imageUrl, /avatar_default_big\.jpg/);
  assert.deepEqual(p.mainOrg, {
    visibility: "V",
    hidden: false,
    sid: "TESTORG",
    name: "Test Org",
    rank: "Captain",
  });
}
// Redacted main org exposes nothing; no org and no bio parse to null.
{
  const hidden = parseProfile(profileHtml({ handle: "Hider", mainOrg: { hidden: true } }));
  assert.equal(hidden.mainOrg.hidden, true);
  assert.equal(hidden.mainOrg.sid, null);
  const bare = parseProfile(profileHtml({ handle: "Loner" }));
  assert.equal(bare.mainOrg, null);
  assert.equal(bare.bio, null);
}
assert.equal(parseProfile("<html>Not a profile</html>").handle, null);

// Citizen organizations page: main + affiliations.
{
  const orgs = parseOrganizations(
    organizationsHtml([
      { sid: "DEMO", name: "Demo Organization", rank: "Member", main: true },
      { sid: "TEST", name: "TEST Squadron", rank: "Cadet" },
      { sid: "CORP", name: "The Corporation", rank: "Junior Associate" },
    ]),
  );
  assert.equal(orgs.length, 3);
  assert.equal(orgs[0].main, true);
  assert.equal(orgs[0].sid, "DEMO");
  assert.equal(orgs[1].main, false);
  assert.equal(orgs[1].sid, "TEST");
  assert.equal(orgs[2].name, "The Corporation");
}

// Public organisation profile page.
{
  const page = parseOrgPage(
    orgPageHtml({
      sid: "TESTORG",
      name: "Test Organization",
      memberCount: 42,
      model: "Organization",
      commitment: "Regular",
      focus: ["Social", "Security"],
      intro: "Welcome aboard.",
      history: "Founded for tests.",
      manifesto: "Fly safe.",
      charter: "Be excellent.",
    }),
  );
  assert.equal(page.sid, "TESTORG");
  assert.equal(page.name, "Test Organization");
  assert.equal(page.memberCount, 42);
  assert.equal(page.model, "Organization");
  assert.equal(page.commitment, "Regular");
  assert.deepEqual(page.focus, ["Social", "Security"]);
  assert.match(page.introText, /Welcome aboard/);
  assert.match(page.historyText, /Founded for tests/);
  assert.match(page.manifestoText, /Fly safe/);
  assert.match(page.charterText, /Be excellent/);
  assert.match(page.logoUrl, /TESTORG\.png/);
}

// Org member list: redacted rows are blank and flagged hidden.
{
  const members = parseOrgMembers(
    membersHtml("TESTORG", [
      { nick: "Alpha", rank: "Cadet", rankLevel: 0 },
      { hidden: true },
      { nick: "Beta", rank: "Officer", rankLevel: 3, main: false },
    ]),
  );
  assert.equal(members.length, 3);
  assert.deepEqual(
    members.map((m) => [m.nick, m.hidden, m.main]),
    [
      ["Alpha", false, true],
      ["", true, false],
      ["Beta", false, false],
    ],
  );
  assert.equal(members[2].rank, "Officer");
  assert.equal(members[0].rankLevel, 0);
  assert.equal(members[2].rankLevel, 3);
}

// RSI rank.level from star width (not alphabetical name heuristics).
{
  assert.equal(parseRankStarLevel('<span class="stars" style="width: 20%;"></span>'), 1);
  assert.equal(parseRankStarLevel('<span class="stars" style="width: 80%;"></span>'), 4);
  assert.equal(parseRankStarLevel('<span class="stars" style="width: 100%;"></span>'), 5);
  assert.equal(
    parseRankStarLevel('<span class="ranking-stars" style="width: 70px;"><span class="stars"></span></span>'),
    5,
  );
  const roster = parseOrgMembers(
    membersHtml("DEMO", [
      { nick: "R1", rank: "Recruit", rankLevel: 1 },
      { nick: "V1", rank: "Vanguard", rankLevel: 4 },
      { nick: "W1", rank: "Wildcard", rankLevel: 5 },
    ]),
  );
  const levels = rankLevelsFromMembers(roster);
  assert.equal(rankStarCount("Recruit", ["Wildcard", "Vanguard", "Recruit"], levels), 1);
  assert.equal(rankStarCount("Vanguard", ["Wildcard", "Vanguard", "Recruit"], levels), 4);
  assert.equal(rankStarCount("Wildcard", ["Wildcard", "Vanguard", "Recruit"], levels), 5);
  // Without levels, alphabetical custom titles invert seniority — prove the trap.
  assert.equal(rankStarCount("Recruit", ["Wildcard", "Vanguard", "Recruit"]), 3);
  assert.deepEqual(sortRanksByLevel(["Wildcard", "Recruit", "Vanguard"], levels), [
    "Recruit",
    "Vanguard",
    "Wildcard",
  ]);
}

// Members-page rank filter catalogs every title (including empty ranks).
{
  assert.equal(rankLevelFromFilterIndex(1), 5);
  assert.equal(rankLevelFromFilterIndex(6), 0);
  const catalogHtml = `
    <div class="filter-members filter-rank">
      <div class="inner clearfix">
        <label class="radio rank">
          <input type="radio" class="js-rank js-form-data" name="rank" value="1">
          <span>Wildcard</span>
        </label>
        <label class="radio rank">
          <input type="radio" class="js-rank js-form-data" name="rank" value="4">
          <span>Recruit</span>
        </label>
        <label class="radio rank">
          <input type="radio" class="js-rank js-form-data" name="rank" value="5">
          <span>Ghost&nbsp;Seat</span>
        </label>
      </div>
    </div>
    <div class="filter-members filter-role"></div>`;
  const catalog = parseOrgRankCatalog(catalogHtml);
  assert.deepEqual(
    catalog.map((row) => [row.name, row.index, row.level]),
    [
      ["Wildcard", 1, 5],
      ["Recruit", 4, 2],
      ["Ghost Seat", 5, 1],
    ],
  );
  const merged = mergeRankPermissionRows(
    [{ rank: "Recruit", ...defaultPermissionsForRank("Recruit") }],
    catalog.map((row) => ({ name: row.name, level: row.level })),
  );
  assert.deepEqual(
    merged.rows.map((row) => row.rank),
    ["Wildcard", "Recruit", "Ghost Seat"],
  );
  assert.equal(merged.rankLevels.wildcard, 5);
  assert.equal(merged.rankLevels.recruit, 2);
  assert.equal(merged.rankLevels["ghost seat"], 1);
  assert.equal(rankStarCount("Wildcard", merged.rows.map((r) => r.rank), merged.rankLevels), 5);
  assert.equal(rankStarCount("Recruit", merged.rows.map((r) => r.rank), merged.rankLevels), 2);
  // Entity-encoded saved titles still match the live catalog spelling.
  const encoded = mergeRankPermissionRows(
    [{ rank: "Affili&eacute;", ...defaultPermissionsForRank("Affilié"), canManageRanks: true }],
    [{ name: "Affilié", level: 1 }],
  );
  assert.equal(encoded.rows.length, 1);
  assert.equal(encoded.rows[0].rank, "Affilié");
  assert.equal(encoded.rows[0].canManageRanks, true);
  assert.equal(encoded.rankLevels["affilié"], 1);
}

assert.ok(HANDLE_PATTERN.test("Pilot_One") && HANDLE_PATTERN.test("a-b"));
assert.ok(!HANDLE_PATTERN.test("ab") && !HANDLE_PATTERN.test("bad handle") && !HANDLE_PATTERN.test("../x"));
assert.ok(looksBlocked("<title>Just a moment...</title>"));
assert.ok(!looksBlocked(profileHtml({ handle: "Pilot_One" })));

// Session tokens: signed, expiring, tamper-proof.
{
  const secret = "s".repeat(40);
  const token = createSessionToken("123", secret, 1_000_000);
  assert.equal(readSessionToken(token, secret, 1_000_000), "123");
  assert.equal(readSessionToken(token, "other".repeat(10), 1_000_000), null);
  assert.equal(readSessionToken(token, secret, 1_000_000 + 8 * 24 * 3600 * 1000), null);
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "999", iat: 1, exp: 9e9 })).toString("base64url");
  assert.equal(readSessionToken(`${forged}.${sig}`, secret, 1_000_000), null);
  assert.equal(readSessionToken(`${body}.`, secret), null);
  assert.equal(readSessionToken(undefined, secret), null);
  assert.equal(readSessionToken("garbage", secret), null);
}

// Rate limiter.
{
  assert.equal(takeToken("t", 2, 1000).ok, true);
  assert.equal(takeToken("t", 2, 1000).ok, true);
  const third = takeToken("t", 2, 1000);
  assert.equal(third.ok, false);
  assert.ok(third.retryAfterSeconds >= 1);
}

assert.equal(isLeaderRankName("Director"), true);
assert.equal(isLeaderRankName("Captain"), false);
assert.equal(defaultPermissionsForRank("Director").canManageRanks, true);
assert.equal(defaultPermissionsForRank("Member").canManageStorage, true);
assert.deepEqual(sortRanksByHierarchy(["Member", "Captain", "Director"]), [
  "Director",
  "Captain",
  "Member",
]);
assert.equal(isTopTwoOrgRank("Director", ["Member", "Captain", "Director"]), true);
assert.equal(isTopTwoOrgRank("Captain", ["Member", "Captain", "Director"]), true);
assert.equal(isTopTwoOrgRank("Member", ["Member", "Captain", "Director"]), false);
assert.equal(rankStarCount("Director", ["Member", "Captain", "Director"]), 3);
assert.equal(rankStarCount("Member", ["Member", "Captain", "Director"]), 1);
assert.equal(rankStarCount("Director"), 5);
assert.equal(isAppOwner(APP_OWNER_DISCORD_ID), true);
assert.equal(isAppOwner("0"), false);

// Migrations through 016 on PGlite (idempotent re-apply of auth/visibility/ranks).
{
  const { readdir } = await import("node:fs/promises");
  const db = new PGlite();
  const files = (await readdir("migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  await db.exec(await readFile("migrations/010_create_member_accounts.sql", "utf8"));
  await db.exec(await readFile("migrations/013_org_select_and_ranks.sql", "utf8"));
  await db.exec(await readFile("migrations/014_entry_visibility.sql", "utf8"));
  await db.exec(await readFile("migrations/015_org_locations.sql", "utf8"));
  await db.exec(await readFile("migrations/016_rank_level.sql", "utf8"));
  const insert = (id, discord, handle, verified = false) =>
    db.query(
      `insert into member_accounts (id, discord_id, discord_username, rsi_handle, handle_verified_at)
       values ($1, $2, 'u', $3, ${verified ? "now()" : "null"})`,
      [id, discord, handle],
    );
  await insert("1", "d1", "Pilot_One", true);
  await assert.rejects(insert("2", "d1", null), /unique|duplicate/i, "one account per Discord id");
  await assert.rejects(insert("3", "d3", "pilot_one"), /unique|duplicate/i, "handle unique ignoring case");
  await insert("4", "d4", null);
  await insert("5", "d5", null);
  await assert.rejects(
    db.query(
      `insert into member_accounts (id, discord_id, discord_username, handle_verified_at)
       values ('6', 'd6', 'u', now())`,
    ),
    /check/i,
    "a verified account needs a handle",
  );
  const row = (await db.query("select org_member, discord_roles, selected_org_sid from member_accounts where id = '1'")).rows[0];
  assert.equal(row.org_member, false);
  assert.equal(row.selected_org_sid, null);
  assert.deepEqual(row.discord_roles, []);
  await db.query(
    `insert into app_orgs (sid, name, home_location, default_refinery_location)
     values ('TESTORG', 'Test Org', 'Area 18', 'Levski')`,
  );
  const loc = (
    await db.query(
      `select home_location, default_refinery_location from app_orgs where sid = 'TESTORG'`,
    )
  ).rows[0];
  assert.equal(loc.home_location, "Area 18");
  assert.equal(loc.default_refinery_location, "Levski");
  await db.query(
    `insert into app_org_members (org_sid, rsi_handle, rank, main)
     values ('TESTORG', 'Pilot_One', 'Captain', true)`,
  );
  await db.query(
    `insert into app_org_rank_permissions
       (org_sid, rank, rank_level, can_manage_storage, can_manage_crafts, can_manage_rep, can_view_members, can_manage_ranks)
     values ('TESTORG', 'Captain', 4, true, true, true, true, false)`,
  );
  const perms = (
    await db.query(
      `select can_manage_ranks, rank_level from app_org_rank_permissions where org_sid = 'TESTORG'`,
    )
  ).rows[0];
  assert.equal(perms.can_manage_ranks, false);
  assert.equal(perms.rank_level, 4);
  await db.query(
    `insert into mining_entries (id, material_name, quantity, quality, owner_discord_id, visibility, shared_org_sids)
     values ('m1', 'Quantanium', 1, 50, 'd1', 'shared', array['TESTORG'])`,
  );
  const vis = (
    await db.query(`select visibility, shared_org_sids[1] as sid from mining_entries where id = 'm1'`)
  ).rows[0];
  assert.equal(vis.visibility, "shared");
  assert.equal(vis.sid, "TESTORG");
}

console.log("smoke-rsi: ok");
