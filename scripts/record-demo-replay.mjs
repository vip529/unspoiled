import { chromium } from "playwright";
import { mkdir, rename } from "node:fs/promises";
import { join } from "node:path";

const BASE = "http://localhost:5173";
const OUT = "artifacts/demo-video";
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: OUT, size: { width: 1440, height: 900 } },
  colorScheme: "dark",
});
const page = await context.newPage();

async function caption(text) {
  await page.evaluate((value) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      el.style.cssText =
        "position:fixed;left:50%;transform:translateX(-50%);bottom:112px;z-index:99999;" +
        "max-width:80vw;text-align:center;background:rgba(10,10,13,.92);border:1px solid #3a3a48;" +
        "border-radius:12px;padding:12px 22px;font:15px 'SF Mono',monospace;letter-spacing:.04em;" +
        "color:#f0c66a;backdrop-filter:blur(8px);pointer-events:none;";
      document.body.appendChild(el);
    }
    el.textContent = value;
  }, text);
}

async function titleCard() {
  await page.setContent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0a0a0d;color:#e9e5da;font-family:'SF Mono',monospace">
    <div style="text-align:center">
      <div style="font-size:46px;letter-spacing:.5em;color:#e8b04b">UNSPOILED</div>
      <div style="margin-top:16px;font-size:15px;color:#cfc9b8">LOCAL REPLAY · NO MODEL CALLS</div>
      <div style="margin-top:8px;font-size:12px;color:#8b8779;letter-spacing:.14em">COMPILED UNIVERSES AND A SAVED BENCHMARK</div>
    </div>
  </body></html>`);
  await page.waitForTimeout(2200);
}

async function endCard() {
  await page.setContent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0a0a0d;color:#e9e5da;font-family:'SF Mono',monospace">
    <div style="text-align:center">
      <div style="font-size:22px;letter-spacing:.3em;color:#e8b04b">UNSPOILED</div>
      <div style="margin-top:14px;font-size:13px;color:#cfc9b8">Saved universes · saved benchmark · zero live calls</div>
    </div>
  </body></html>`);
  await page.waitForTimeout(1800);
}

async function scene(url, selector, hold, text) {
  await page.goto(BASE + url);
  await page.waitForSelector(selector, { timeout: 30000 });
  if (text) await caption(text);
  await page.waitForTimeout(hold);
}

async function scrubTo(target, steps = 8) {
  const slider = page.locator('.timeline input[type="range"]');
  const current = Number(await slider.inputValue());
  const total = Math.abs(target - current);
  const count = Math.min(steps, Math.max(1, total));
  const direction = target >= current ? 1 : -1;
  for (let i = 1; i <= count; i += 1) {
    const value = Math.round(current + (direction * total * i) / count);
    await slider.evaluate((el, next) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      if (setter) setter.call(el, String(next));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    await page.waitForTimeout(180);
  }
}

await titleCard();

await scene(
  "/?corpus=mahabharata&tab=mysteries&unit=252",
  ".mystery",
  2600,
  "One question at checkpoint 252: who is the unseen speaker at the lake?",
);
await scrubTo(254, 2);
await caption("Same question at checkpoint 254: resolved, with unit citations");
await page.waitForTimeout(2600);

await scene(
  "/?corpus=mahabharata&tab=web&unit=100",
  ".react-flow",
  2200,
  "The relationship graph at checkpoint 100",
);
await scrubTo(140, 10);
await caption("New characters and edges appear at their stamped unlock units");
await page.waitForTimeout(2200);

await scene(
  "/?corpus=mahabharata&tab=dossier&unit=400&char=arjuna",
  ".milestone.redacted",
  2400,
  "Arjuna at checkpoint 400: future milestones are redacted bars",
);
await scrubTo(452, 10);
await caption("Cross unit 452 and the dossier unlocks");
await page.waitForTimeout(2600);

await scene(
  "/?corpus=mahabharata&unit=900&proof=1",
  ".scorecard",
  4600,
  "Saved benchmark (Dec 10): exact citations separate from judged metrics",
);

await endCard();

const video = page.video();
await context.close();
await browser.close();
const source = await video.path();
const destination = join(OUT, "unspoiled-replay.webm");
await rename(source, destination);
console.log(`video: ${destination}`);
