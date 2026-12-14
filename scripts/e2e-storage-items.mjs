import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3201/sc-org-tools";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const openTab = (name) => page.getByRole("tab", { name, exact: false }).filter({ hasText: name }).first().click();
const rowFor = (name) => page.locator("[data-testid=items-table] .storage-row", { hasText: name }).first();
const sharedCount = async () =>
  Number((await page.getByTestId("shared-count").innerText()).match(/^(\d+)/)?.[1]);

try {
  await page.goto(`${base}/storage/`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByTestId("storage-table").waitFor();

  for (const label of ["Materials", "Loot", "Crafted", "Shared"]) {
    assert((await page.getByRole("tab", { name: new RegExp(`^${label}`) }).count()) === 1, `Missing ${label} tab`);
  }

  await openTab("Loot");
  const lootCount = Number((await page.getByTestId("items-count").innerText()).match(/^(\d+)/)?.[1]);
  assert(lootCount > 50, `Loot tab should list the Wikelo loot items, got ${lootCount}`);
  assert((await rowFor("Venture Core").count()) === 1, "Loot should include Venture Core");
  assert((await page.locator("[data-testid=items-table] .storage-row", { hasText: /^Ouratite|^Iron/ }).count()) === 0, "Materials must not appear under Loot");
  const tongue = await rowFor("Yormandi Tongue").innerText();
  assert(/Mira Voss/.test(tongue) && /\b4\b/.test(tongue), `Seeded Yormandi Tongue should be held by Mira: ${tongue}`);

  await openTab("Crafted");
  const crafted = Number((await page.getByTestId("items-count").innerText()).match(/^(\d+)/)?.[1]);
  assert(crafted > 100, `Crafted tab should list every blueprint output, got ${crafted}`);
  assert(/Nova Reyes/.test(await rowFor("AD6B Ballistic Gatling").innerText()), "Seeded craft should be held by Nova");

  await openTab("Shared");
  const startShared = await sharedCount();
  assert(startShared === 4, `Seed shares 4 lines, got ${startShared}`);
  const scrip = page.locator("[data-testid=holding-row]", { hasText: "MG Scrip" });
  await scrip.getByLabel("Take MG Scrip as").selectOption({ label: "Nova Reyes (Skybreaker)" });
  await scrip.getByRole("button", { name: "Take", exact: true }).click();
  await page.waitForFunction((n) => Number(document.querySelector("[data-testid=shared-count]")?.textContent?.match(/^(\d+)/)?.[1]) === n, startShared - 1);

  await openTab("Loot");
  assert(/Nova Reyes/.test(await rowFor("MG Scrip").innerText()), "Taken MG Scrip should now be held by Nova");

  await rowFor("Venture Core").click();
  const detail = page.getByTestId("items-detail");
  await detail.waitFor();
  const form = detail.getByTestId("add-stock-form");
  await form.locator("input[name=quantity]").fill("2");
  await form.locator("select[name=holderId]").selectOption({ label: "Kade Lindqvist (Static)" });
  await form.locator("input[name=shared]").check();
  await form.getByRole("button", { name: "Add stock" }).click();
  await detail.getByTestId("holdings-list").waitFor();
  assert(/2/.test(await rowFor("Venture Core").innerText()), "Venture Core should now show 2 in storage");

  await openTab("Shared");
  assert((await sharedCount()) === startShared, "Newly shared Venture Core should be offered");
  await page.getByRole("button", { name: /Kade Lindqvist/ }).click();
  assert((await sharedCount()) === 2, "Offered-by filter should narrow to Kade's two lines");

  await openTab("Materials");
  await page.locator(".storage-row", { hasText: "Iron" }).first().locator(".storage-link").click();
  const materialDetail = page.getByTestId("storage-detail");
  await materialDetail.waitFor();
  const lines = materialDetail.getByTestId("holdings-list").locator("[data-testid=holding-row]");
  assert((await lines.count()) > 0, "Material detail should list its held lines");
  assert((await lines.filter({ hasText: "Shared" }).count()) > 0, "Iron detail should show holder and Shared controls");

  await page.getByRole("link", { name: "Crafting", exact: true }).click();
  await page.getByRole("heading", { name: "Craft planner" }).waitFor();
  const combo = page.getByRole("combobox").first();
  await combo.click();
  await combo.fill("Org Starter");
  await page.getByRole("option", { name: /Org Starter Cargo Kit/ }).first().click();
  await page.locator('input[type="number"]').first().fill("1");
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Mark crafted"));
    return btn && !btn.disabled;
  });
  await page.getByRole("button", { name: "Mark crafted / complete" }).click();
  await page.locator(".entry-list").getByRole("heading", { name: "Org Starter Cargo Kit" }).first().waitFor();
  await page.getByRole("link", { name: "Storage", exact: true }).click();
  await page.getByTestId("storage-table").waitFor();
  await openTab("Crafted");
  const kit = await rowFor("Org Starter Cargo Kit").innerText();
  assert(/\b1\b/.test(kit), `A completed craft should stock its output: ${kit}`);
  await openTab("Materials");
  const names = await page.locator(".storage-row .storage-link").allInnerTexts();
  assert(!names.includes("Org Starter Cargo Kit") && !names.includes("MG Scrip"), "Items must not leak into the Materials list");

  assert(errors.length === 0, `Page errors: ${errors.join(" | ")}`);
  console.log("e2e-storage-items: ok");
} finally {
  await browser.close();
}
