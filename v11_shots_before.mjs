import { chromium } from 'playwright-core';
import fs from 'node:fs';

// V11 "before" capture: the V10 site that is live today.
const BASE = process.env.SHOT_BASE || 'https://www.singaporeyouth.com';
const OUT = 'screenshots/v11-before';
fs.mkdirSync(OUT, { recursive: true });
const PAGES = [
  ['home', '/'],
  ['network', '/network/'],
  ['teams', '/people/'],
  ['work', '/impact/'],
];

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const log = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
for (const [name, path] of PAGES) {
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1200);
  const file = `${OUT}/en-${name}-1440.png`;
  await page.screenshot({ path: file, fullPage: true });
  log.push({ name, file, height: await page.evaluate(() => document.body.scrollHeight) });
}
await ctx.close();

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const mp = await mobile.newPage();
for (const [name, path] of PAGES) {
  await mp.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  await mp.waitForTimeout(1000);
  await mp.screenshot({ path: `${OUT}/mobile-${name}-390.png`, fullPage: true });
}
await mobile.close();
await browser.close();
console.log(JSON.stringify(log, null, 1));
