import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:3000");


const screenshotPath =
  process.env.SCREENSHOT_PATH ??
  path.resolve(
    "C:/Users/Charles/AppData/Local/Cursor/AgentStores/cursor_agent_stores/bc-870bbec1-cea9-4d6f-93fe-2787012c011f/files/media/faction-rep.png",
  );

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  colorScheme: "dark",
});

try {
  const suffix = Date.now().toString().slice(-5);
  const name = `Pilot-${suffix}`;

  await page.goto(`${base}/rep`, { waitUntil: "networkidle", timeout: 180_000 });
  await page.getByRole("heading", { name: "Reputation", level: 1 }).waitFor();

  const roster = page.locator("#roster form");
  await roster.locator('input[name="name"]').fill(name);
  await roster.locator('input[name="callsign"]').fill(`CS-${suffix}`);
  await roster.getByRole("button", { name: "Add crewmate" }).click();
  await page
    .locator("#roster")
    .getByRole("heading", { name })
    .waitFor({ timeout: 20000 });

  const update = page.locator("#update-rep form");
  const crewmateSelect = update.locator("select").nth(0);
  const crewmateOptions = await crewmateSelect.locator("option").allTextContents();
  const crewmateLabel =
    crewmateOptions.find((label) => label.includes(name)) ?? crewmateOptions[0];
  if (!crewmateLabel) throw new Error("No crewmate options");
  await crewmateSelect.selectOption({ label: crewmateLabel.trim() });
  // Prefer Headhunters or first available faction with mission kinds
  const factionSelect = update.locator("select").nth(1);
  const options = await factionSelect.locator("option").allTextContents();
  const preferred =
    options.find((label) => /Headhunters/i.test(label)) ??
    options.find((label) => /Bounty Hunters/i.test(label)) ??
    options[0];
  if (!preferred) throw new Error("No faction options");
  await factionSelect.selectOption({ label: preferred.trim() });
  await update.locator('input[type="number"]').fill("2500");
  await update.locator('input[placeholder*="verified"]').fill("e2e standing check");
  await update.getByRole("button", { name: /Save reputation|Update reputation/ }).click();

  await page
    .locator("#ledger")
    .getByRole("heading", { name })
    .first()
    .waitFor({ timeout: 20000 });

  const ledgerText = await page.locator("#ledger").innerText();
  if (!ledgerText.includes("2500") && !ledgerText.includes("2,500")) {
    throw new Error(`Expected rep value in ledger.\n${ledgerText}`);
  }

  // Query: pick mission kind if available and ensure match shows
  const query = page.locator("#who-can-run");
  const kindSelect = query.locator("select").nth(1);
  const kinds = await kindSelect.locator("option").allTextContents();
  const kind = kinds.find((label) => label && label !== "Any kind");
  if (kind) {
    await kindSelect.selectOption({ label: kind });
  }
  await query.getByText(name).first().waitFor({ timeout: 10000 });

  await mkdir(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(
    JSON.stringify({
      ok: true,
      crewmate: name,
      faction: preferred,
      screenshot: screenshotPath,
    }),
  );
} finally {
  await browser.close();
}
