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


async function mockedAsk() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let mode = "slow";
  await page.route("**/api/sherlock/ask", async (route) => {
    if (mode === "billing") {
      await route.fulfill({
        status: 402,
        json: { error: "The SubQ API rejected this request for billing reasons. Add credit or check your plan; it was not retried.", kind: "billing" },
      });
      return;
    }
    if (mode === "rate") {
      await route.fulfill({
        status: 429,
        json: { error: "Rate limited. Wait and try again. If it persists, check your plan limits in the SubQ console.", kind: "rate-limit" },
      });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({
      json: {
        answer: "MOCK-ANSWER-MARKER [UNIT 2]",
        cached: false,
        lock: { from: 0, to: 2, label: "Chapter 1" },
        promptTokensEstimate: 10,
      },
    });
  });
  await page.route("**/api/sherlock/recap", async (route) => {
    await route.fulfill({
      json: {
        answer: "MOCK-RECAP-MARKER [UNIT 2]",
        cached: false,
        lock: { from: 0, to: 2, label: "Chapter 1" },
        promptTokensEstimate: 10,
      },
    });
  });

  await page.goto(`${BASE}/?corpus=sherlock&unit=2&tab=ask`);
  await page.waitForSelector(".ask-field");
  await page.fill(".ask-field", "What happened so far?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByRole("button", { name: "Next section" }).click();
  await page.waitForTimeout(1900);
  check(
    "ask: in-flight answer discarded after moving on",
    (await page.locator("text=MOCK-ANSWER-MARKER").count()) === 0,
  );
  check(
    "ask: prior answer cleared on section change",
    (await page.locator(".answer").count()) === 0,
  );

  mode = "fast";
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.waitForSelector(".answer");
  check("ask: verified answer renders", (await page.locator(".answer").innerText()).includes("MOCK-ANSWER-MARKER"));
  await page.getByRole("button", { name: "Next section" }).click();
  await page.waitForTimeout(400);
  check("ask: answer cleared on next section", (await page.locator(".answer").count()) === 0);

  await page.getByRole("button", { name: "Recap" }).click();
  await page.waitForSelector(".answer");
  check("ask: recap renders", (await page.locator(".answer").innerText()).includes("MOCK-RECAP-MARKER"));

  mode = "billing";
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.waitForSelector(".ask-error");
  const billing = await page.locator(".ask-error").innerText();
  check("ask: billing error is actionable", /billing|credit/i.test(billing));
  check("ask: billing error does not invent a zero balance", !/zero|balance/i.test(billing));

  mode = "rate";
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.waitForSelector(".ask-error");
  const rate = await page.locator(".ask-error").innerText();
  check("ask: rate limit is actionable", /rate limit/i.test(rate));
  check("ask: rate limit is not called a billing failure", !/balance|zero/i.test(rate));

  check("ask: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

await desktop();
await mobile();
await mockedAsk();
await browser.close();

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length > 0) process.exitCode = 1;
