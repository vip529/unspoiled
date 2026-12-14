import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const prefix = process.argv[2] ?? "before";
const dir = "artifacts/design";
await mkdir(dir, { recursive: true });

const browser = await chromium.launch();
for (const [name, width, height] of [
  ["1440", 1440, 900],
  ["390", 390, 844],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto("http://localhost:5173/?corpus=mahabharata&tab=web&unit=116");
  await page.waitForSelector(".reader-text");
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/${prefix}-${name}.png` });
  console.log(`${dir}/${prefix}-${name}.png`);
  await page.close();
}
await browser.close();
