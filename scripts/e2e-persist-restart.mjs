/**
 * Mining + storage entry persistence across process restart (on-disk PGlite).
 *
 *   node scripts/e2e-persist-restart.mjs
 *
 * Starts `next start` with PGLITE_DATA_DIR, adds a mining run and a storage
 * stock line, stops the server, starts it again on the same data dir, and
 * checks both rows are still visible. Auth is left off so holdings stay open.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT ?? 3227);
const site = `http://127.0.0.1:${port}`;
const marker = `persist-${Date.now().toString(36)}`;
const miningSession = `mining-${marker}`;
const stockNote = `stock-${marker}`;
const dataDir = await mkdtemp(path.join(tmpdir(), "sc-org-pglite-"));

const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_ENV: "production",
  DATABASE_URL: "",
  PGLITE_DATA_DIR: dataDir,
  // No Discord → auth off → holdings open for stock add.
  DISCORD_CLIENT_ID: "",
  DISCORD_CLIENT_SECRET: "",
  DISCORD_REDIRECT_URI: "",
  SESSION_SECRET: "",
  PORT: String(port),
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
const step = (name) => console.log(JSON.stringify({ ok: true, step: name, marker, dataDir }));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitReady(timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${site}/mine`, { redirect: "manual" });
      if (res.ok || (res.status >= 300 && res.status < 400)) return;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error(`Server did not become ready on ${site}`);
}

function startServer() {
  const child = spawn(
    process.execPath,
    [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port), "-H", "127.0.0.1"],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  return {
    child,
    log: () => log,
    async stop() {
      if (child.exitCode !== null) return;
      child.kill("SIGTERM");
      await Promise.race([
        new Promise((resolve) => child.once("exit", resolve)),
        sleep(10_000).then(() => child.kill("SIGKILL")),
      ]);
      await sleep(500);
    },
  };
}

async function pickMaterial(page, scope, name) {
  const input = scope.locator(".material-selector-control input").first();
  await input.click();
  await input.fill(name);
  await page.locator(".material-selector-option", { hasText: name }).first().click();
}

if (process.env.SKIP_BUILD === "1") {
  step("build-skipped");
} else {
  console.log(JSON.stringify({ ok: true, step: "building", dataDir }));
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
    console.error(buildLog.slice(-6000));
    throw new Error(`next build failed with code ${buildCode}`);
  }
  step("built");
}

let server = startServer();
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  colorScheme: "dark",
});
const page = await context.newPage();
page.setDefaultTimeout(60_000);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

try {
  await waitReady();
  step("server-1-ready");

  // --- Mining entry ---
  await page.goto(`${site}/mine`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Add entry", exact: true }).click();
  const form = page.locator("#add-entry form");
  await form.waitFor();
  await form.getByPlaceholder("Friday night run").fill(miningSession);
  const location = form.getByPlaceholder("Lyria");
  await location.click();
  await location.fill("Lyria");
  await page.locator(".material-selector-option", { hasText: "Lyria" }).first().click();
  const block = form.getByTestId("run-material").first();
  await pickMaterial(page, block, "Quantainium");
  await block.getByTestId("lot-quantity").first().fill("7.25");
  await block.getByTestId("lot-quality").first().fill("880");
  await form.getByRole("button", { name: "Add entry" }).click();
  await page.getByText(/Entry added/i).waitFor({ timeout: 20_000 });
  await page.getByRole("tab", { name: "View entry list" }).click();
  const runCard = page.getByTestId("entry-run").filter({ hasText: miningSession }).first();
  await runCard.waitFor({ timeout: 20_000 });
  assert(
    /Quantainium/i.test(await runCard.innerText()) && /880/.test(await runCard.innerText()),
    "Mining entry missing material/quality after save",
  );
  step("mining-saved");

  // --- Storage stock ---
  await page.goto(`${site}/storage`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("show-empty").waitFor({ timeout: 30_000 });
  await page.getByTestId("show-empty").click();
  await page.getByTestId("items-table").waitFor();
  await page.getByTestId("storage-search").fill("Venture Core");
  const venture = page.locator("[data-testid=items-table] .storage-row", { hasText: "Venture Core" }).first();
  await venture.waitFor();
  await venture.click();
  const detail = page.getByTestId("items-detail");
  await detail.waitFor();
  const stockForm = detail.getByTestId("add-stock-form");
  await stockForm.locator("input[name=quantity]").fill("3");
  await stockForm.locator("input[name=notes]").fill(stockNote);
  await stockForm.getByRole("button", { name: "Add stock" }).click();
  await detail.getByTestId("holdings-list").waitFor({ timeout: 20_000 });
  await page.getByTestId("storage-search").fill("Venture Core");
  assert(/\b3\b/.test(await venture.innerText()), `Venture Core should show 3 after add: ${await venture.innerText()}`);
  step("storage-saved");

  // --- Add item popup: catalog pick + custom name ---
  if (await page.getByTestId("items-detail").count()) {
    await page.getByTestId("items-detail").getByRole("button", { name: "Close" }).click();
  }
  await page.getByTestId("add-item").click();
  const dialog = page.getByTestId("add-item-dialog");
  await dialog.waitFor();
  await dialog.getByTestId("add-item-search").fill("Quantainium");
  await dialog.locator("[data-testid^=add-item-row-material-]").filter({ hasText: "Quantainium" }).first().click();
  await dialog.getByTestId("add-item-minable").waitFor();
  assert(
    (await dialog.getByTestId("add-item-minable").locator("#add-entry form, form").count()) > 0 ||
      (await dialog.getByRole("button", { name: /Add picked up|Add entry/i }).count()) > 0,
    "Minable pick should show mining layout",
  );
  await dialog.getByTestId("minable-quality-toggle").waitFor();
  assert(
    (await dialog.getByTestId("minable-quality-picked-up").getAttribute("aria-pressed")) === "true",
    "Default quality mode should be picked up",
  );
  await dialog.getByTestId("minable-quality-mined").click();
  assert(
    (await dialog.getByTestId("minable-quality-mined").getAttribute("aria-pressed")) === "true",
    "Mined quality mode should activate",
  );
  assert(
    (await dialog.getByTestId("lot-quality").count()) > 0,
    "Mined mode should show full quality input",
  );
  await dialog.getByTestId("minable-quality-picked-up").click();
  assert(
    (await dialog.locator(".picked-up-choice").count()) === 2,
    "Picked-up mode should show 0/500 choices",
  );
  await dialog.getByTestId("add-item-back").click();
  await dialog.getByTestId("add-item-browse").waitFor();

  const customItem = `Custom Widget ${marker}`;
  await dialog.getByTestId("add-item-search").fill(customItem);
  await dialog.getByTestId("add-item-custom").click();
  await dialog.getByTestId("add-item-stock").waitFor();
  await dialog.getByTestId("stock-item-quantity").fill("5");
  await dialog.getByTestId("add-stock-submit").click();
  await page.getByTestId("storage-search").fill(customItem);
  const customRow = page.locator("[data-testid=items-table] .storage-row", { hasText: customItem }).first();
  await customRow.waitFor({ timeout: 20_000 });
  assert(/\b5\b/.test(await customRow.innerText()), `Custom item should show qty 5: ${await customRow.innerText()}`);
  step("custom-item-saved");

  // --- Restart ---
  await server.stop();
  step("server-stopped");
  server = startServer();
  await waitReady();
  step("server-2-ready");

  // Mining still there
  await page.goto(`${site}/mine`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "View entry list" }).click();
  const afterMine = page.locator("body");
  await page.getByText(miningSession).first().waitFor({ timeout: 20_000 });
  const mineText = await afterMine.innerText();
  assert(mineText.includes(miningSession), "Mining session missing after restart");
  assert(/Quantainium/i.test(mineText), "Quantainium missing after restart");
  assert(/880/.test(mineText), "Quality 880 missing after restart");
  step("mining-persisted");

  // Storage still there
  await page.goto(`${site}/storage`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("items-table").waitFor({ timeout: 30_000 });
  await page.getByTestId("storage-search").fill("Venture Core");
  const venture2 = page.locator("[data-testid=items-table] .storage-row", { hasText: "Venture Core" }).first();
  await venture2.waitFor({ timeout: 20_000 });
  assert(/\b3\b/.test(await venture2.innerText()), `Venture Core qty lost after restart: ${await venture2.innerText()}`);
  await venture2.click();
  await page.getByTestId("items-detail").waitFor();
  const detailText = await page.getByTestId("items-detail").innerText();
  assert(/3/.test(detailText), "Storage detail qty missing after restart");
  step("storage-persisted");

  await page.getByTestId("storage-search").fill(customItem);
  const customAfter = page.locator("[data-testid=items-table] .storage-row", { hasText: customItem }).first();
  await customAfter.waitFor({ timeout: 20_000 });
  assert(/\b5\b/.test(await customAfter.innerText()), `Custom item lost after restart: ${await customAfter.innerText()}`);
  step("custom-item-persisted");

  assert(pageErrors.length === 0, `Page errors: ${pageErrors.join(" | ")}`);
  console.log(
    JSON.stringify({
      ok: true,
      step: "done",
      marker,
      dataDir,
      miningSession,
      stockNote,
      customItem,
    }),
  );
} catch (error) {
  console.error(server.log().slice(-4000));
  throw error;
} finally {
  await browser.close().catch(() => {});
  await server.stop().catch(() => {});
  await rm(dataDir, { recursive: true, force: true }).catch(() => {});
}
