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
        "position:fixed;left:50%;transform:translateX(-50%);bottom:108px;z-index:99999;" +
        "background:rgba(10,10,13,.88);border:1px solid #2a2a36;border-radius:999px;" +
        "padding:8px 18px;font:12px 'SF Mono',monospace;letter-spacing:.08em;color:#e8b04b;" +
        "backdrop-filter:blur(6px);white-space:nowrap;pointer-events:none;";
      document.body.appendChild(el);
    }
    el.textContent = value;
  }, text);
}

async function titleCard() {
  await page.setContent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0a0a0d;color:#e9e5da;font-family:'SF Mono',monospace">
    <div style="text-align:center">
      <div style="font-size:44px;letter-spacing:.5em;color:#e8b04b">UNSPOILED</div>
      <div style="margin-top:18px;font-size:13px;color:#8b8779;letter-spacing:.18em">2,792 UNITS · 3.09M TOKENS · ONE 4M SAVANT PASS</div>
    </div>
  </body></html>`);
  await page.waitForTimeout(2400);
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
    await page.waitForTimeout(170);
  }
}

await titleCard();

await scene(
  "/?corpus=mahabharata&tab=web&unit=110",
  ".reader-text",
  2800,
  "One 4M pass compiled the Mahabharata into 2,792 units",
);

await scene(
  "/?corpus=mahabharata&tab=mysteries&unit=116",
  ".mystery",
  2200,
  "Every thread is stamped with the unit where it is revealed",
);
await scrubTo(117, 3);
await page.waitForTimeout(2200);

await scene(
  "/?corpus=mahabharata&tab=dossier&unit=400&char=arjuna",
  ".milestone.redacted",
  2800,
  "Future milestones render as redacted bars, not text",
);
await scrubTo(452, 10);
await caption("Cross the unlock unit and the dossier opens");
await page.waitForTimeout(2400);

await scene(
  "/?corpus=mahabharata&tab=ask&unit=116",
  "textarea",
  1200,
  "Answers are built only from text up to your position",
);
await page.fill("textarea", "Who are the Pandavas enemies so far?");
await page.click(".primary-button");
await page.waitForSelector(".answer", { timeout: 90000 });
await page.waitForTimeout(3800);

await scene(
  "/?corpus=mahabharata&unit=900&proof=1",
  ".scorecard",
  4200,
  "BM25 RAG cites future chapters; Savant cannot",
);

await scene(
  "/?corpus=mahabharata&tab=web&unit=1200",
  ".reader-text",
  2600,
  "2,792 units. Zero tokens past your progress.",
);

const video = page.video();
await context.close();
await browser.close();
const source = await video.path();
const destination = join(OUT, "unspoiled-demo.webm");
await rename(source, destination);
console.log(`video: ${destination}`);
