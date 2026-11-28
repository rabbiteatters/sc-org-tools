import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const screenshotPath =
  process.env.SCREENSHOT_PATH ??
  path.resolve(
    "C:/Users/Charles/AppData/Local/Cursor/AgentStores/cursor_agent_stores/bc-870bbec1-cea9-4d6f-93fe-2787012c011f/files/media/mission-blueprint-browser.png",
  );

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

try {
  await page.goto(`${base}/catalog`, {
    waitUntil: "networkidle",
    timeout: 240_000,
  });
  await page.getByRole("heading", { name: "Missions & blueprints" }).waitFor();
  await page.getByRole("heading", { name: "Catalog browser" }).waitFor();

  const status = page.locator(".catalog-status");
  await status.waitFor({ timeout: 120_000 });
  const statusText = await status.innerText();
  if (!/missions/i.test(statusText) || !/blueprints/i.test(statusText)) {
    throw new Error(`Unexpected catalog status: ${statusText}`);
  }

  const missionTab = page.getByRole("tab", { name: /Missions/i });
  await missionTab.click();
  const firstMission = page.locator(".scmdb-list .scmdb-row").first();
  await firstMission.waitFor({ timeout: 60_000 });
  await firstMission.click();
  await page.locator(".scmdb-detail-inner h3").waitFor();

  const blueprintTab = page.getByRole("tab", { name: /Blueprints/i });
  await blueprintTab.click();
  const firstBlueprint = page.locator(".scmdb-list .scmdb-row").first();
  await firstBlueprint.waitFor({ timeout: 60_000 });
  await firstBlueprint.click();
  await page.getByRole("heading", { name: /Materials/i }).waitFor();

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

  await mkdir(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(
    JSON.stringify({
      ok: true,
      missions: payload.missions.length,
      blueprints: payload.blueprints.length,
      source: payload.source,
      screenshot: screenshotPath,
    }),
  );
} finally {
  await browser.close();
}
