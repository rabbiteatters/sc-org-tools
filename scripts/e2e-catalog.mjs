import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const screenshotPath =
  process.env.SCREENSHOT_PATH ??
  path.resolve(
    "C:/Users/Charles/AppData/Local/Cursor/AgentStores/cursor_agent_stores/bc-870bbec1-cea9-4d6f-93fe-2787012c011f/files/media/scmdb-aligned-catalog.png",
  );

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

try {
  await page.goto(`${base}/catalog`, {
    waitUntil: "networkidle",
    timeout: 300_000,
  });
  await page.getByRole("heading", { name: "Catalog", level: 1 }).waitFor();
  await page.getByRole("heading", { name: "Catalog browser" }).waitFor();

  const status = page.locator(".catalog-status");
  await status.waitFor({ timeout: 180_000 });
  const statusText = await status.innerText();
  if (!/merged|missions|blueprints/i.test(statusText)) {
    throw new Error(`Unexpected catalog status: ${statusText}`);
  }

  const missionTab = page.getByRole("tab", { name: /Missions/i });
  await missionTab.click();
  const firstMission = page.locator(".scmdb-list .scmdb-card").first();
  await firstMission.waitFor({ timeout: 60_000 });
  await firstMission.click();
  await page.locator(".scmdb-detail-inner h3").waitFor();
  await page.getByRole("heading", { name: /Crew who can run this/i }).waitFor();

  // Filters closer to SCMDB mental model
  const systemSelect = page.getByLabel("System", { exact: true });
  if ((await systemSelect.count()) > 0) {
    const options = await systemSelect.locator("option").allTextContents();
    const system = options.find((text) => /^(Stanton|Pyro|Nyx)$/i.test(text.trim()));
    if (system) {
      await systemSelect.selectOption({ label: system.trim() });
      await page.waitForTimeout(250);
    }
  }

  const blueprintTab = page.getByRole("tab", { name: /Blueprints/i });
  await blueprintTab.click();
  const firstBlueprint = page.locator(".scmdb-list .scmdb-card").first();
  await firstBlueprint.waitFor({ timeout: 60_000 });
  await firstBlueprint.click();
  await page.getByRole("heading", { name: /Materials/i }).waitFor();
  await page
    .getByRole("heading", { name: /Crew who can craft/i })
    .waitFor();

  const api = await page.request.get(`${base}/api/scmdb-catalog`);
  if (!api.ok()) throw new Error(`API status ${api.status()}`);
  const payload = await api.json();
  if (!Array.isArray(payload.missions) || payload.missions.length < 10) {
    throw new Error(`Expected many missions, got ${payload.missions?.length}`);
  }
  if (!Array.isArray(payload.blueprints) || payload.blueprints.length < 10) {
    throw new Error(
      `Expected many blueprints, got ${payload.blueprints?.length}`,
    );
  }
  const sample = payload.missions[0];
  for (const key of [
    "displayTitle",
    "systems",
    "tags",
    "rewardAuec",
    "baseXp",
    "mergeCount",
  ]) {
    if (!(key in sample)) {
      throw new Error(`Mission payload missing ${key}`);
    }
  }
  if (!Array.isArray(payload.systems) || !Array.isArray(payload.tags)) {
    throw new Error("Catalog missing systems/tags filter lists");
  }

  await missionTab.click();
  await page.locator(".scmdb-list .scmdb-card").first().waitFor();

  await mkdir(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(
    JSON.stringify({
      ok: true,
      missions: payload.missions.length,
      missionRows: payload.counts?.missionRows,
      blueprints: payload.blueprints.length,
      systems: payload.systems?.length,
      tags: payload.tags,
      source: payload.source,
      scmdbVersion: payload.scmdbVersion,
      screenshot: screenshotPath,
    }),
  );
} finally {
  await browser.close();
}
