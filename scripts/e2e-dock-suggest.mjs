/**
 * Dock search recommendations (static preview): each recommendation starts
 * with a chip naming its type, a separator resets the word being matched, and
 * Enter takes the highlighted recommendation and shows the next round.
 *
 *   BASE_URL=http://127.0.0.1:4174/sc-org-tools node scripts/e2e-dock-suggest.mjs
 */
import { chromium } from "playwright";
import { appBase } from "./app-base.mjs";
const base = appBase("http://127.0.0.1:4173/sc-org-tools");


const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const fail = (message) => {
  throw new Error(message);
};

try {
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  const search = page.getByTestId("stock-search");
  const options = page.getByTestId("stock-suggestion");
  const read = async () =>
    options.evaluateAll((items) =>
      items.map((item) => ({
        chip: item.querySelector(".suggest-chip")?.textContent?.trim() ?? "",
        text: item.querySelector(".suggest-text")?.textContent?.trim() ?? "",
        active: item.hasAttribute("data-active"),
      })),
    );

  await search.click();
  const starters = await read();
  if (!starters.length || starters.some((item) => !item.chip)) fail("Focusing the empty search should offer starter recommendations");

  await search.fill("");
  await page.keyboard.type("quan");
  let list = await read();
  if (!list.length || list[0].text !== "Quantainium" || list[0].chip !== "Ore" || !list[0].active) {
    fail(`"quan" should recommend Quantainium first with an Ore chip: ${JSON.stringify(list)}`);
  }

  await page.keyboard.press("Enter");
  if ((await search.inputValue()) !== "Quantainium ") fail(`Enter should take the recommendation and add a separator: "${await search.inputValue()}"`);
  list = await read();
  if (!list.some((item) => item.chip === "Logic" && item.text === "or") || list.some((item) => item.text === "Quantainium")) {
    fail(`Enter should show a fresh round of recommendations: ${JSON.stringify(list)}`);
  }
  if (list.some((item) => item.active)) fail("A fresh round should not pre-select anything, so Enter can't change the search by accident");

  await page.keyboard.type("or leg");
  list = await read();
  if (list[0]?.chip !== "Rarity" || list[0]?.text !== "Legendary") {
    fail(`A separator should reset matching to the new word: ${JSON.stringify(list)}`);
  }

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Escape");
  if (await page.getByTestId("stock-suggestions").count()) fail("Escape should close the recommendations");

  await search.fill("");
  await page.keyboard.type("day");
  list = await read();
  if (!list.some((item) => item.chip === "Location")) fail(`"day" should recommend a Location: ${JSON.stringify(list)}`);

  await search.fill("");
  await page.keyboard.type("ref");
  list = await read();
  if (list[0]?.chip !== "State" || list[0]?.text !== "refined") fail(`"ref" should recommend refined as a State: ${JSON.stringify(list)}`);

  await search.fill("");
  await page.keyboard.type("9");
  list = await read();
  if (!list.some((item) => item.chip === "Quality" && item.text === "9++")) fail(`A number should offer quality ranges: ${JSON.stringify(list)}`);

  await search.fill("");
  await page.keyboard.type("epic,leg");
  list = await read();
  if (list[0]?.text !== "Legendary") fail(`A comma should reset matching too: ${JSON.stringify(list)}`);
  await options.first().click();
  if ((await search.inputValue()) !== "epic,Legendary ") fail(`Clicking a recommendation should take it: "${await search.inputValue()}"`);

  await search.fill("");
  await page.keyboard.type("legendary");
  list = await read();
  if (!list.some((item) => item.text === "legendary++")) fail(`A full rarity word should offer its ++ range: ${JSON.stringify(list)}`);

  await search.fill("");
  await page.mouse.click(5, 5);
  await page.keyboard.press("Tab");
  if (await page.getByTestId("stock-suggestions").count()) fail("Leaving the search should close the recommendations");

  if (errors.length) fail(`Page errors: ${errors.join(" | ")}`);
  console.log("dock-suggest ok");
} finally {
  await browser.close();
}
