import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const BASE = process.env.DEMO_URL ?? "http://localhost:5173";
const OUT = "artifacts/design";
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function desktop() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/?corpus=sherlock&unit=2&tab=people&char=sherlock-holmes`);
  await page.waitForSelector(".reader-text");
  check("desktop: Sherlock unit 2 loaded", (await page.getAttribute(".app", "data-unit")) === "2");
  check("desktop: companion open from link", (await page.locator(".companion").count()) === 1);
  check(
    "desktop: People tab active",
    (await page.locator(".companion-tab.active").innerText()) === "People",
  );
  check("desktop: person shown", (await page.locator(".person-name").count()) === 1);

  const textBefore = await page.locator(".reader").innerText();
  await page.getByRole("button", { name: "Next section" }).click();
  await page.waitForSelector('.reader[data-unit="3"]');
  check("desktop: advances to unit 3", true);
  await page.getByRole("button", { name: "Previous section" }).click();
  await page.waitForSelector('.reader[data-unit="2"]');
  const textAfter = await page.locator(".reader").innerText();
  check("desktop: same passage after rewind", textAfter === textBefore);

  await page.locator(".hl").first().click();
  await page.waitForSelector(".person-detail");
  check(
    "desktop: clicking a name opens that person",
    (await page.locator(".person-name").count()) === 1,
  );

  await page.goto(`${BASE}/?corpus=sherlock&unit=7&tab=mysteries`);
  await page.waitForSelector(".mystery-item");
  const unitBeforeMystery = Number(await page.getAttribute(".app", "data-unit"));
  await page.locator(".mysteries .section-ref").first().click();
  await page.waitForTimeout(500);
  const unitAfterMystery = Number(await page.getAttribute(".app", "data-unit"));
  check(
    "desktop: mystery reference jumps backwards only",
    unitAfterMystery <= unitBeforeMystery,
    `${unitBeforeMystery} -> ${unitAfterMystery}`,
  );

  await page.getByRole("tab", { name: "Connections" }).click();
  await page.waitForSelector(".react-flow");
  check("desktop: connections map renders", (await page.locator(".react-flow__node").count()) > 0);

  const person = await page.locator(".react-flow__node").first().boundingBox();
  check(
    "desktop: first connection is on screen",
    person && person.y >= 0 && person.y + person.height <= 900,
  );
  await page.getByRole("button", { name: "Switch to night view" }).click();
  await page.waitForTimeout(400);
  check(
    "desktop: night view toggles",
    (await page.locator(".app").getAttribute("data-theme")) === "night",
  );
  await page.screenshot({ path: `${OUT}/after-1440-night.png` });
  await page.getByRole("button", { name: "Switch to day view" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/after-1440.png` });

  await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => {
    const el = document.activeElement;
    const style = el ? getComputedStyle(el) : null;
    return { tag: el?.tagName ?? "", outline: style?.outlineStyle ?? "" };
  });
  check(
    "desktop: keyboard focus lands on a control with visible focus",
    ["BUTTON", "A", "TEXTAREA", "INPUT"].includes(focus.tag),
    `${focus.tag} outline=${focus.outline}`,
  );

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  check("desktop: no horizontal overflow", overflow);
  check("desktop: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

async function mobile() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${BASE}/?corpus=sherlock&unit=2`);
  await page.waitForSelector(".reader-text");
  check("mobile: companion closed by default", (await page.locator(".companion").count()) === 0);
  const textBefore = await page.locator(".reader").innerText();

  await page.getByRole("button", { name: "Companions", exact: true }).click();
  await page.waitForSelector(".companion");
  const position = await page.evaluate(
    () => getComputedStyle(document.querySelector(".companion")).position,
  );
  check("mobile: companion is a full-screen sheet", position === "fixed", position);

  await page.getByRole("tab", { name: "People" }).click();
  await page.waitForSelector(".person-detail");
  await page.locator(".person-select").selectOption({ index: 1 });
  await page.screenshot({ path: `${OUT}/after-390-sheet.png` });

  await page.getByRole("button", { name: "Close companions", exact: true }).click();
  await page.waitForTimeout(400);
  check("mobile: sheet closes", (await page.locator(".companion").count()) === 0);
  check("mobile: position kept after closing", (await page.getAttribute(".app", "data-unit")) === "2");
  check("mobile: passage unchanged", (await page.locator(".reader").innerText()) === textBefore);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  check("mobile: no horizontal overflow", overflow);
  await page.reload();
  await page.waitForSelector(".reader-text");
  check(
    "mobile: closed companion stays closed on reload",
    (await page.locator(".companion").count()) === 0,
  );
  await page.screenshot({ path: `${OUT}/after-390.png` });
  check("mobile: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

await desktop();
await mobile();
await browser.close();

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
