import { chromium } from "playwright";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3201/sc-org-tools";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const side = page.getByTestId("category-sidebar");
const openTab = (name) => page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
const pick = (name) => side.getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) }).click();
const countOf = async (name) =>
  Number((await side.getByRole("button", { name: new RegExp(`^${name}\\s*\\d+$`) }).innerText()).match(/(\d+)\s*$/)?.[1]);
const itemRows = () => page.locator("[data-testid=items-table] .storage-row td:first-child");
const names = async () => (await itemRows().allInnerTexts()).map((s) => s.trim());

try {
  await page.goto(`${base}/storage/`, { waitUntil: "networkidle", timeout: 120_000 });
  await page.getByTestId("storage-table").waitFor();

  await side.waitFor();
  const materialsAll = await countOf("All items");
  assert(materialsAll >= 40, `All items count should cover every material, got ${materialsAll}`);
  await pick("Gems");
  const gems = await countOf("Gems");
  const gemRows = await page.locator("[data-testid=storage-table] .storage-row").count();
  assert(gems > 5 && gemRows === gems, `Gems category should list ${gems} rows, got ${gemRows}`);
  assert((await page.locator("[data-testid=storage-table] .storage-row", { hasText: /^Iron/ }).count()) === 0, "Iron is not a gem");
  await page.getByTestId("storage-sort").selectOption("name:desc");
  const gemNames = (await page.locator("[data-testid=storage-table] .storage-row td:first-child").allInnerTexts()).map((s) => s.replace("◆", "").trim());
  assert(gemNames[0].localeCompare(gemNames[gemNames.length - 1]) > 0, `Name Z to A sort failed: ${gemNames}`);
  await side.getByRole("button", { name: /^All items/ }).click();
  assert((await page.locator("[data-testid=storage-table] .storage-row").count()) === materialsAll, "All items should restore the full list");

  await openTab("Loot");
  await pick("Armor");
  await pick("Helmets");
  let list = await names();
  assert(list.includes("Ace Interceptor Helmet"), `Helmets should include Ace Interceptor Helmet: ${list}`);
  assert(!list.includes("Coda Pistol") && !list.includes("Monde Arms"), "Helmets should not include pistols or arms");
  assert(list.length === (await countOf("Helmets")), "Row count should equal the Helmets badge");
  await pick("Armor");
  list = await names();
  assert(list.includes("Monde Arms") && list.includes("Ace Interceptor Helmet"), "Armor group should include every armor sub-category");
  await side.getByRole("button", { name: /^All items/ }).click();
  await pick("Currency & medals");
  list = await names();
  assert(list.includes("MG Scrip") && list.includes("Wikelo Favor") && !list.includes("Venture Core"), `Currency category: ${list}`);

  await openTab("Crafted");
  assert((await side.getByRole("button", { name: /^Ship components/ }).count()) === 1, "Crafted should offer Ship components");
  await pick("Weapons");
  await pick("Pistols");
  list = await names();
  assert(list.includes("Arclight Pistol") && !list.includes("Arclight Pistol Battery (30 cap)"), "Pistols exclude magazines");
  assert(list.length === (await countOf("Pistols")), "Pistol rows should equal badge");
  await page.getByTestId("items-sort").selectOption("name-desc");
  list = await names();
  assert(list[0].localeCompare(list[list.length - 1]) > 0, "Crafted sort Z to A failed");
  await openTab("Loot");
  assert((await side.getByRole("button", { name: /^Currency & medals/ }).getAttribute("aria-current")) === "true", "Loot keeps its own category selection");
  await openTab("Crafted");
  assert((await names()).length === list.length, "Crafted category should persist when switching tabs");

  await openTab("Shared");
  assert((await page.getByTestId("category-sidebar").count()) === 0, "Shared tab has no category sidebar");

  assert(errors.length === 0, `Page errors: ${errors.join("; ")}`);
  console.log("e2e-storage-categories: ok");
} finally {
  await browser.close();
}
