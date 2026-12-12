// Accessibility audit: loads every page in a real browser in both themes and runs axe-core (WCAG 2.1 A and AA).
// Run with `npm run a11y`. Set CHROMIUM_PATH to use an already-installed browser.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { createServer } from "vite";

const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PAGES = ["/", "/svelte.html", "/app.html"];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
// axe gives up on contrast wherever a pseudo-element overlaps the text (paper grain, panel ticks, card edges), which
// here is almost everywhere. Contrast is therefore measured in a second pass with those decorations switched off.
const NO_PSEUDO = "*::before, *::after { content: none !important; }";

const server = await createServer({ server: { port: 5311, strictPort: true }, logLevel: "error" });
await server.listen();
const executablePath =
  process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH) ? process.env.CHROMIUM_PATH : undefined;
const browser = await chromium.launch({ executablePath });

let total = 0;
let judged = 0;
let unjudged = 0;

async function audit(page, name) {
  await page.addScriptTag({ content: axeSource });
  const first = await page.evaluate(
    (tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }),
    TAGS,
  );
  const style = await page.addStyleTag({ content: NO_PSEUDO });
  const second = await page.evaluate(() => window.axe.run(document, { runOnly: ["color-contrast"] }));
  await style.evaluate((el) => el.remove());
  unjudged += second.incomplete.reduce((n, v) => n + v.nodes.length, 0);
  judged += second.passes.reduce((n, v) => n + v.nodes.length, 0);
  const violations = [...first.violations.filter((v) => v.id !== "color-contrast"), ...second.violations];
  for (const v of violations) {
    console.log(`\n${name}  ${v.id} (${v.impact}): ${v.help}`);
    for (const n of v.nodes.slice(0, 6))
      console.log(
        `   ${n.target.join(" ")}\n     ${n.html.slice(0, 110)}\n     ${n.failureSummary?.split("\n").slice(1, 3).join(" ").trim()}`,
      );
    if (v.nodes.length > 6) console.log(`   … and ${v.nodes.length - 6} more`);
  }
  return violations.reduce((n, v) => n + v.nodes.length, 0);
}

for (const path of PAGES) {
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(`http://localhost:5311${path}`);
    await page.waitForTimeout(700);
    const name = `${path} [${colorScheme}]`;
    let found = await audit(page, name);
    // overlays are only in the tree while open
    const trigger = page.locator("[data-menu-trigger]").first();
    if (await trigger.count()) {
      await trigger.click();
      found += await audit(page, `${name} menu open`);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Open dialog" }).click();
      found += await audit(page, `${name} dialog open`);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Raise a failure" }).click();
      found += await audit(page, `${name} toast showing`);
    }
    // every tab of the demo app
    for (const tab of await page.getByRole("tab").all()) {
      if (path !== "/app.html") break;
      await tab.click();
      await page.waitForTimeout(200);
      found += await audit(page, `${name} tab “${(await tab.textContent())?.trim()}”`);
    }
    console.log(`${found ? "✗" : "✓"} ${name}: ${found} node${found === 1 ? "" : "s"} failing`);
    total += found;
    await context.close();
  }
}
await browser.close();
await server.close();
if (total) {
  console.log(`\n${total} accessibility failures.`);
  process.exit(1);
}
console.log(
  `\na11y: no WCAG 2.1 A/AA or best-practice failures that axe can detect. Contrast measured on ${judged} text nodes; ${unjudged} could not be judged automatically. This is not a screen-reader test.`,
);
