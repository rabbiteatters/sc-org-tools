/**
 * End-to-end test for Discord login + RSI org membership verification.
 * Starts a mock Discord / RSI server, then `next dev` configured against it,
 * and drives the account page and Storage gating with Playwright.
 *
 *   node scripts/e2e-account.mjs            # PORT (default 3217) must be free
 *
 * Needs no network and no real credentials. Stop any other `next dev` for this
 * checkout first (they share the .next directory).
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createMockState, startMock } from "./mock-external.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT ?? 3217);
const site = `http://127.0.0.1:${port}`;
const base = site;
const state = createMockState();
state.orgMembers.TESTORG = [
  { nick: "Pilot_One", rank: "Captain" },
  { nick: "Org_Director", rank: "Director" },
  { hidden: true },
];
state.orgMembers.OTHERORG = [{ nick: "Wingman", rank: "Boss" }];
state.profiles.set("pilot_one", {
  handle: "Pilot_One",
  bio: null,
  mainOrg: { sid: "TESTORG", name: "Test Org", rank: "Captain" },
  affiliations: [{ sid: "OTHERORG", name: "Other Org", rank: "Recruit" }],
});
state.profiles.set("wingman", {
  handle: "Wingman",
  bio: null,
  mainOrg: { sid: "OTHERORG", name: "Other Org", rank: "Boss" },
});

const mock = await startMock(state);
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: "",
  PGLITE_DATA_DIR: "",
  DISCORD_CLIENT_ID: "test-client",
  DISCORD_CLIENT_SECRET: "test-secret",
  DISCORD_REDIRECT_URI: `${site}/api/auth/discord/callback`,
  SESSION_SECRET: "e2e-session-secret-e2e-session-secret",
  DISCORD_GUILD_ID: "guild-1",
  ORG_SID: "TESTORG",
  DISCORD_API_BASE: `${mock.url}/api/v10`,
  DISCORD_AUTHORIZE_URL: `${mock.url}/oauth2/authorize`,
  RSI_BASE_URL: mock.url,
  PORT: String(port),
};
// Production server avoids Turbopack HMR full-reload loops that abort Playwright navigations.
console.log(JSON.stringify({ ok: true, step: "building" }));
const build = spawn(
  process.execPath,
  [path.join(root, "node_modules/next/dist/bin/next"), "build"],
  { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
);
let buildLog = "";
build.stdout.on("data", (chunk) => (buildLog += chunk));
build.stderr.on("data", (chunk) => (buildLog += chunk));
const buildCode = await new Promise((resolve) => build.on("exit", resolve));
if (buildCode !== 0) {
  console.error(buildLog.slice(-4000));
  throw new Error(`next build failed with code ${buildCode}`);
}
const server = spawn(
  process.execPath,
  [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"],
  {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let serverLog = "";
server.stdout.on("data", (chunk) => (serverLog += chunk));
server.stderr.on("data", (chunk) => (serverLog += chunk));

const browser = await chromium.launch();
const errors = [];
let failed = false;

/** Profile Orgs use a custom listbox — open it before reading options. */
async function openOrgSelect(page) {
  const trigger = page.getByTestId("org-select");
  await trigger.waitFor();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") {
    await trigger.click();
  }
}

async function orgOption(page, sid) {
  await openOrgSelect(page);
  const option = page.getByTestId(`account-org-${sid}`);
  await option.waitFor();
  return option;
}

async function orgOptionText(page, sid) {
  return (await (await orgOption(page, sid)).innerText()) ?? "";
}

async function selectProfileOrg(page, sid) {
  await openOrgSelect(page);
  await page.getByTestId(`account-org-${sid}`).click();
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
const step = (name) => console.log(JSON.stringify({ ok: true, step: name }));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const users = {};
async function newUser(name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, colorScheme: "dark" });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  page.on("pageerror", (error) => errors.push(error.message));
  users[name] = { context, page };
  return users[name];
}

async function signIn(page, who) {
  state.loginAs = who;
  await page.goto(`${site}/profile`, { waitUntil: "load" });
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/auth/discord/callback")),
    page.getByTestId("discord-login-page").click(),
  ]);
  await page.waitForLoadState("load");
  if (!page.url().includes("/profile")) {
    await page.goto(`${site}/profile`, { waitUntil: "load" });
  }
}

async function assertLastChecked(page) {
  const text = (await page.getByTestId("org-last-checked").innerText()).trim();
  assert(text !== "never", `Last checked should be stamped, got "${text}"`);
}

async function openProfileEdit(page) {
  await page.getByTestId("profile-mode-edit").click();
  await page.getByTestId("profile-mode-edit").waitFor();
}

async function openProfileSettings(page) {
  if (!page.url().includes("/profile")) {
    await page.goto(`${site}/profile`, { waitUntil: "load" });
  }
  await page.getByTestId("profile-open-settings").click();
  await page.getByTestId("settings-default-org").waitFor();
}

async function claimAndVerify(page, handle) {
  const previous = await page
    .getByTestId("verification-code")
    .innerText({ timeout: 500 })
    .catch(() => null);
  if ((await page.getByTestId("handle-input").count()) === 0) {
    await openProfileEdit(page);
  }
  await page.getByTestId("handle-input").fill(handle);
  await page.getByTestId("get-code").click();
  await page.waitForFunction(
    (old) => {
      const text = document.querySelector("[data-testid=verification-code]")?.textContent?.trim();
      return Boolean(text) && text !== old;
    },
    previous?.trim() ?? null,
  );
  const code = (await page.getByTestId("verification-code").innerText()).trim();
  assert(/^SCORG-[A-Z2-9]{8}$/.test(code), `Unexpected code ${code}`);
  return code;
}

async function flash(page, pattern) {
  await page.getByText(pattern).first().waitFor();
}

async function openVentureCoreDetail(page) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await page.goto(`${base}/storage`, { waitUntil: "domcontentloaded" });
      await page.getByTestId("show-empty").waitFor({ timeout: 30_000 });
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(750);
    }
  }
  await page.getByTestId("show-empty").click();
  await page.getByTestId("items-table").waitFor();
  await page.getByTestId("storage-search").fill("Venture Core");
  await page.locator("[data-testid=items-table] .storage-row", { hasText: "Venture Core" }).first().click();
  const detail = page.getByTestId("items-detail");
  await detail.waitFor();
  return detail.getByTestId("add-stock-form");
}

async function recheck(page) {
  await sleep(8300);
  if (!(await page.getByTestId("recheck-org").count())) {
    await page.goto(`${site}/profile`, { waitUntil: "load" });
  }
  await page.getByTestId("recheck-org").click();
}

try {
  for (let i = 0; i < 180; i += 1) {
    const ready = await fetch(`${site}/api/auth/session`).then((r) => r.ok, () => false);
    if (ready) break;
    if (server.exitCode !== null) throw new Error(`next dev exited:\n${serverLog}`);
    assert(i < 179, `next dev did not start:\n${serverLog}`);
    await sleep(1000);
  }
  step("server ready");

  // 1. Signed out.
  const alice = await newUser("alice");
  {
    const { page } = alice;
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await page.getByTestId("discord-login-page").waitFor();
    await page.getByTestId("discord-login").waitFor();
    const form = await openVentureCoreDetail(page);
    await page.getByTestId("holding-access-note").waitFor();
    assert(/Sign in with Discord/.test(await page.getByTestId("holding-access-note").innerText()), "Signed-out note should ask for login");
    assert(await form.getByRole("button", { name: "Add stock" }).isDisabled(), "Add stock must be locked when signed out");
    step("signed-out storage is read only");
  }

  // 2. Discord user outside the guild is refused.
  const carol = await newUser("carol");
  {
    state.loginAs = "carol";
    await carol.page.goto(`${site}/profile`, { waitUntil: "load" });
    await carol.page.getByTestId("discord-login-page").click();
    await carol.page.getByTestId("auth-error").waitFor();
    assert(/not a member of the org's Discord server/.test(await carol.page.getByTestId("auth-error").innerText()), "Guild refusal message");
    assert((await carol.context.cookies()).every((c) => c.name !== "sc_session"), "No session for non-guild member");
    assert(state.lastScope === "identify guilds.members.read", `Scopes were ${state.lastScope}`);
    step("guild membership required");
  }

  // 3. Alice: login, handle claim, verification and org check.
  {
    const { page, context } = alice;
    await signIn(page, "alice");
    await page.getByTestId("discord-identity").waitFor();
    assert(/Alice/.test(await page.getByTestId("discord-identity").innerText()), "Discord identity shown");
    const session = (await context.cookies()).find((c) => c.name === "sc_session");
    assert(session?.httpOnly && session.sameSite === "Lax", "Session cookie must be httpOnly + Lax");
    assert(!(await page.evaluate(() => document.cookie)).includes("sc_session"), "Session cookie must not be script-readable");
    await page.getByTestId("account-menu").waitFor();
    assert(
      (await page.getByTestId("account-menu").getByTestId("account-verify-tag").count()) === 0,
      "Header chip should not show verified or unverified",
    );
    assert(
      (await page.getByTestId("account-menu-name").innerText()).trim().length > 0,
      "Header chip shows the display name",
    );

    await claimAndVerify(page, "Ghost_Pilot");
    await page.getByTestId("verify-handle").click();
    await flash(page, /no citizen with that handle/);
    step("handle not found");

    const code = await claimAndVerify(page, "Pilot_One");
    await page.getByTestId("verify-handle").click();
    await flash(page, /was not found in the bio/);
    state.profiles.get("pilot_one").bio = `Fly safe ${code.toLowerCase()} o7`;
    await page.waitForLoadState("load");
    await page.getByTestId("verify-handle").click();
    await page.getByTestId("handle-verified").waitFor();
    assert(
      /captain/i.test(await page.getByTestId("profile-org-TESTORG").innerText()),
      "Profile org list shows rank after verify",
    );
    assert(
      /Pilot_One/.test(await page.getByTestId("account-display-name").innerText()),
      "Verified RSI handle is shown",
    );
    await page.getByTestId("profile-picture").waitFor();
    assert(
      (await page.getByTestId("profile-picture-cycle").getAttribute("data-avatar-source")) === "rsi",
      "Verified profile starts on the RSI picture",
    );
    await page.getByTestId("profile-picture-cycle").click();
    await page.getByTestId("profile-picture-source").filter({ hasText: "Discord" }).waitFor();
    await page.reload({ waitUntil: "load" });
    assert(
      (await page.getByTestId("profile-picture-cycle").getAttribute("data-avatar-source")) ===
        "discord",
      "Discord picture choice survives reload",
    );
    await page.getByTestId("profile-picture-cycle").click();
    await page.getByTestId("profile-picture-source").filter({ hasText: "RSI" }).waitFor();
    step("profile picture cycles between RSI and Discord");
    {
      const profileTag = page.getByTestId("account-identity").getByTestId("account-verify-tag");
      assert(/verified/i.test(await profileTag.innerText()), "Profile shows verified tag");
      assert(
        (await profileTag.getAttribute("class"))?.includes("badge-verified"),
        "Profile verified tag uses green badge",
      );
    }
    {
      const chip = page.getByTestId("account-menu");
      assert((await chip.getByTestId("account-verify-tag").count()) === 0, "Header chip has no verified badge");
      assert(/Pilot_One/.test(await chip.getByTestId("account-menu-name").innerText()), "Header chip shows the display name");
      assert(!/verified|unverified/i.test(await chip.innerText()), "Header chip text is picture and name only");
    }
    await page.getByTestId("profile-org-memberships").waitFor();
    await assertLastChecked(page);
    await openProfileSettings(page);
    await page.getByTestId("profile-visibility").waitFor();
    assert(
      (await page.getByTestId("profile-visibility-private").getAttribute("aria-pressed")) === "true",
      "New profiles start private",
    );
    {
      const guest = await browser.newContext();
      const guestPage = await guest.newPage();
      await guestPage.goto(`${site}/profile/Pilot_One`, { waitUntil: "load" });
      await guestPage.getByTestId("public-profile-unavailable").waitFor();
      await guest.close();
    }
    await page.getByTestId("profile-visibility-public").click();
    await page.getByText(/Profile is public/).waitFor();
    {
      const guest = await browser.newContext();
      const guestPage = await guest.newPage();
      await guestPage.goto(`${site}/profile/Pilot_One`, { waitUntil: "load" });
      await guestPage.getByTestId("public-profile-handle").waitFor();
      assert(
        /Pilot_One/.test(await guestPage.getByTestId("public-profile-handle").innerText()),
        "Public profile shows the RSI handle",
      );
      assert(
        (await guestPage.getByTestId("public-profile-discord").count()) === 0,
        "Public profile hides Discord identity by default",
      );
      assert(
        (await guestPage.getByTestId("public-profile-orgs").count()) === 1,
        "Public profile shows organisations by default",
      );
      await guest.close();
    }
    await page.getByTestId("profile-field-handle").click();
    await page.getByText(/RSI handle is hidden/).waitFor();
    await page.getByTestId("profile-field-orgs").click();
    await page.getByText(/Organisations are hidden/).waitFor();
    await page.getByTestId("profile-field-discord").click();
    await page.getByText(/Discord identity is visible/).waitFor();
    {
      const guest = await browser.newContext();
      const guestPage = await guest.newPage();
      await guestPage.goto(`${site}/profile/Pilot_One`, { waitUntil: "load" });
      await guestPage.getByTestId("public-profile").waitFor();
      assert(
        (await guestPage.getByTestId("public-profile-handle").count()) === 0,
        "Hidden RSI handle must not appear on the visitor profile",
      );
      assert(
        (await guestPage.getByTestId("public-profile-orgs").count()) === 0,
        "Hidden organisations must not appear on the visitor profile",
      );
      assert(
        /Alice/.test(await guestPage.getByTestId("public-profile-discord").innerText()),
        "Visible Discord identity appears on the visitor profile",
      );
      const shown = `${await guestPage.locator("h1").innerText()} ${await guestPage.getByTestId("public-profile").innerText()}`;
      assert(!shown.includes("Pilot_One"), "Hidden RSI handle must not appear in the visitor profile");
      await guest.close();
    }
    await page.getByTestId("profile-field-handle").click();
    await page.getByText(/RSI handle is visible/).waitFor();
    await page.getByTestId("profile-field-orgs").click();
    await page.getByText(/Organisations are visible/).waitFor();
    await page.getByTestId("profile-field-discord").click();
    await page.getByText(/Discord identity is hidden/).waitFor();
    await page.getByTestId("profile-visibility-private").click();
    await page.getByText(/Profile is private/).waitFor();
    step("profile visibility private and public");
    await page.getByTestId("account-org-list").waitFor();
    assert(
      (await (await orgOption(page, "TESTORG")).getAttribute("data-configured")) === "true",
      "Configured app org should be active",
    );
    assert(
      (await (await orgOption(page, "OTHERORG")).getAttribute("data-configured")) === "false",
      "Orgs not set up for the app should be marked not set up",
    );
    // Close listbox after option checks.
    await page.keyboard.press("Escape");
    await page.getByTestId("org-select").waitFor();
    assert(
      (await page.getByTestId("org-select").getAttribute("data-value")) === "",
      "Personal mode is the default after verify",
    );

    // Personal mode: verified users can manage storage without selecting an org.
    {
      const personalForm = await openVentureCoreDetail(page);
      assert(
        (await page.getByTestId("holding-access-note").count()) === 0,
        "Personal mode sees no lock",
      );
      await personalForm.locator("input[name=quantity]").fill("1");
      await personalForm.getByRole("button", { name: "Add stock" }).click();
      await page.getByTestId("items-detail").getByTestId("holdings-list").waitFor();
      step("personal mode can add stock");
    }

    await openProfileSettings(page);
    await selectProfileOrg(page, "TESTORG");
    await page.getByTestId("set-default-org").click();
    await flash(page, /Org view: TESTORG|Selected TESTORG|TESTORG/i);
    await page.goto(`${site}/TESTORG/manage`, { waitUntil: "load" });
    await page.getByTestId("org-manage").waitFor();
    await page.getByTestId("init-org").click();
    await flash(page, /Initialized TESTORG/);
    await page.goto(`${site}/TESTORG`, { waitUntil: "load" });
    await page.getByTestId("org-hub").waitFor();
    await page.getByTestId("org-hub-back").waitFor();
    await page.getByTestId("org-hub-manage").waitFor();
    await page.getByTestId("org-hub-rsi").waitFor();
    assert(
      (await page.getByTestId("org-hub-init").count()) === 0,
      "Hub must not show Init (manage-only)",
    );
    await page.getByTestId("org-hub-setup").waitFor();
    await page.getByTestId("org-hub-tabs").waitFor();
    await page.getByTestId("org-hub-tab-details").waitFor();
    await page.getByTestId("org-hub-intro").waitFor();
    await page.getByTestId("org-hub-detail-tab-history").click();
    await page.getByTestId("org-hub-history").waitFor();
    await page.getByTestId("org-hub-tab-members").click();
    await page.getByTestId("org-hub-members").waitFor();
    await page.getByTestId("org-hub-ranks").waitFor();
    assert(
      (await page.getByTestId("org-hub-member-Pilot_One").getAttribute("data-app-verified")) ===
        "true",
      "Hub marks verified app accounts on the member list",
    );
    await page.getByTestId("org-hub-member-verified-Pilot_One").waitFor();
    step("handle verified, org selected, manage initialized, hub verified badge");

    const form = await openVentureCoreDetail(page);
    assert((await page.getByTestId("holding-access-note").count()) === 0, "Verified member sees no lock");
    await form.locator("input[name=quantity]").fill("2");
    await form.getByRole("button", { name: "Add stock" }).click();
    await page.getByTestId("items-detail").getByTestId("holdings-list").waitFor();
    assert(
      (await page.getByTestId("account-menu").getByTestId("account-verify-tag").count()) === 0,
      "Header chip still has no verified badge",
    );
    step("verified member can add stock");
  }

  // 4. Bob: duplicate handle, then a non-member who joins as an affiliate.
  const bob = await newUser("bob");
  {
    const { page } = bob;
    await signIn(page, "bob");
    await openProfileEdit(page);
    await page.getByTestId("handle-input").fill("pilot_one");
    await page.getByTestId("get-code").click();
    await flash(page, /already verified by another Discord account/);
    step("one Discord account per handle");

    const code = await claimAndVerify(page, "Wingman");
    state.profiles.get("wingman").bio = code;
    await page.getByTestId("verify-handle").click();
    await page.getByTestId("handle-verified").waitFor();
    {
      const { page: alicePage } = alice;
      await alicePage.goto(`${site}/profile`, { waitUntil: "load" });
      await openProfileSettings(alicePage);
      await alicePage.getByTestId("profile-visibility-org").click();
      await alicePage.getByText(/org \/ friends/).waitFor();
      await page.goto(`${site}/profile/Pilot_One`, { waitUntil: "load" });
      await page.getByTestId("public-profile-handle").waitFor();
      const guest = await browser.newContext();
      const guestPage = await guest.newPage();
      await guestPage.goto(`${site}/profile/Pilot_One`, { waitUntil: "load" });
      await guestPage.getByTestId("public-profile-unavailable").waitFor();
      await guest.close();
      await alicePage.getByTestId("profile-visibility-private").click();
      await alicePage.getByText(/Profile is private/).waitFor();
      step("org / friends can open a shared-org profile");
    }
    // Personal mode: Wingman is not in TESTORG but can still manage personal holdings.
    {
      const form = await openVentureCoreDetail(page);
      assert(
        (await page.getByTestId("holding-access-note").count()) === 0,
        "Personal mode works without the configured org",
      );
      assert(
        !(await form.getByRole("button", { name: "Add stock" }).isDisabled()),
        "Verified personal user can add stock",
      );
      step("non-TESTORG member works in personal mode");
    }

    await openProfileSettings(page);
    await selectProfileOrg(page, "OTHERORG");
    await page.getByTestId("set-default-org").click();
    await flash(page, /Org view: OTHERORG|Selected OTHERORG|OTHERORG/i);
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await page.getByTestId("recheck-org").click();
    await flash(page, /member of OTHERORG|OTHERORG/i);
    assert(
      /boss/i.test(await page.getByTestId("profile-org-OTHERORG").innerText()),
      "Recheck keeps the RSI org list on Profile",
    );
    step("re-check refreshes the org list");

    state.orgMembers.TESTORG.push({ nick: "Wingman", rank: "Officer", main: false });
    state.profiles.get("wingman").affiliations = [
      { sid: "OTHERORG", name: "Other Org", rank: "Boss" },
      { sid: "TESTORG", name: "Test Org", rank: "Officer" },
    ];
    await recheck(page);
    assert(
      /officer/i.test(await page.getByTestId("profile-org-TESTORG").innerText()),
      "Affiliate appears in the Profile org list with rank",
    );
    await openProfileSettings(page);
    await selectProfileOrg(page, "TESTORG");
    await page.getByTestId("set-default-org").click();
    step("affiliate found in the member list");

    state.rsiMode = "blocked";
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await recheck(page);
    await flash(page, /RSI refused the request/);
    assert(
      /officer/i.test(await page.getByTestId("profile-org-TESTORG").innerText()),
      "A blocked check must not revoke membership",
    );
    state.rsiMode = "ok";
    step("blocked RSI keeps last known status");
  }

  // 5. Redacted main org is reported, not treated as a plain "not a member".
  {
    const { page } = alice;
    state.profiles.get("pilot_one").mainOrg = { hidden: true };
    state.orgMembers.TESTORG = [{ hidden: true }];
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await recheck(page);
    await page.getByText(/RSI hides redacted members/i).first().waitFor();
    await openVentureCoreDetail(page);
    await page.getByTestId("holding-access-note").waitFor();
    step("redacted org shown and gated");

    state.profiles.get("pilot_one").mainOrg = { sid: "TESTORG", name: "Test Org", rank: "Captain" };
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await recheck(page);
    assert(
      /captain/i.test(await page.getByTestId("profile-org-TESTORG").innerText()),
      "Re-check restores membership in the Profile org list",
    );
    step("re-check restores membership");
  }

  // 6. Unlink frees the handle; sign out; forged cookies are ignored.
  {
    const { page, context } = alice;
    await openProfileEdit(page);
    await page.getByTestId("unlink-handle").click();
    await page.getByTestId("handle-input").waitFor();
    await page.getByTestId("get-code").waitFor();
    await bob.page.getByTestId("handle-input").waitFor({ state: "detached" }).catch(() => undefined);
    await page.getByTestId("account-menu").click();
    await page.getByTestId("account-menu-logout").click();
    assert((await context.cookies()).every((c) => c.name !== "sc_session"), "Sign out clears the session");
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await page.getByTestId("discord-login-page").waitFor();
    await context.addCookies([{ name: "sc_session", value: "eyJzdWIiOiIxMDAxIn0.forged", url: site }]);
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await page.getByTestId("discord-login-page").waitFor();
    step("unlink, sign out and forged cookie");
  }

  {
    const { page } = bob;
    await page.goto(`${site}/profile`, { waitUntil: "load" });
    await openProfileEdit(page);
    await page.getByTestId("unlink-handle").click();
    await page.getByTestId("get-code").waitFor();
    await page.getByTestId("handle-input").fill("Pilot_One");
    await page.getByTestId("get-code").click();
    await page.getByTestId("code-box").waitFor();
    step("freed handle can be claimed by another account");
  }

  assert(errors.length === 0, `Page errors: ${errors.join(" | ")}`);
  console.log("e2e-account: ok");
} catch (error) {
  failed = true;
  console.error(error);
  for (const [name, user] of Object.entries(users)) {
    console.error(`--- ${name} page: ${user.page.url()} ---\n${(await user.page.innerText("body").catch(() => "")).slice(0, 1500)}`);
  }
  console.error("--- next dev log (tail) ---\n" + serverLog.slice(-3000));
} finally {
  await browser.close();
  server.kill("SIGTERM");
  await mock.close();
  process.exit(failed ? 1 : 0);
}
