// V18 interaction walkthrough recordings (desktop + mobile) via Playwright video capture.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.V18_SITE || 'http://127.0.0.1:4400';
const OUT = 'screenshots/v18-interaction';
fs.mkdirSync(OUT, { recursive: true });
const wait = (p, ms) => p.waitForTimeout(ms);

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--force-device-scale-factor=1'],
});

async function record(label, viewport, script) {
  const ctx = await browser.newContext({
    viewport,
    isMobile: label === 'mobile',
    hasTouch: label === 'mobile',
    recordVideo: { dir: path.join(OUT, `raw-${label}`), size: viewport },
  });
  const page = await ctx.newPage();
  await script(page);
  const video = page.video();
  const target = path.join(OUT, label === 'mobile' ? 'v18-mobile-walkthrough.webm' : 'v18-desktop-walkthrough.webm');
  await page.close();
  await ctx.close();
  let src = null;
  try { src = await video.path(); } catch { src = null; }
  if (!src || !fs.existsSync(src)) {
    const dir = path.join(OUT, `raw-${label}`);
    const cands = fs.readdirSync(dir).filter((f) => f.endsWith('.webm'));
    if (cands.length) src = path.join(dir, cands.sort().pop());
  }
  fs.copyFileSync(src, target);
  fs.rmSync(path.join(OUT, `raw-${label}`), { recursive: true, force: true });
  return target;
}

async function scrollThrough(page, steps = 10, pause = 240) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, 620);
    await wait(page, pause);
  }
}

const desktop = await record('desktop', { width: 1440, height: 900 }, async (page) => {
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(page, 1200);
  await scrollThrough(page, 7, 320);

  // map <-> country team link
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(page, 400);
  const pin = await page.$('.map-pin');
  if (pin) { await pin.click().catch(() => {}); await wait(page, 900); }
  await page.evaluate(() => {
    const s = document.querySelector('select');
    if (s) { s.value = 'SG'; s.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await wait(page, 1200);

  // nav through pages
  for (const p of ['/about/', '/network/', '/people/', '/impact/', '/ai/', '/partnerships/', '/contact/']) {
    await page.goto(BASE + p, { waitUntil: 'load' });
    await wait(page, 700);
    await scrollThrough(page, 3, 260);
  }

  // directory search + pagination
  await page.goto(BASE + '/people/', { waitUntil: 'load' });
  await wait(page, 600);
  await page.evaluate(() => {
    const i = document.querySelector('input[type="search"], .directory input');
    if (i) { i.value = 'S'; i.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await wait(page, 900);

  // AI topic switch
  await page.goto(BASE + '/ai/', { waitUntil: 'load' });
  await wait(page, 600);
  for (const i of [1, 3, 5]) {
    await page.evaluate((n) => {
      const t = document.querySelectorAll('[data-topic], .topic-tab, .area-tab');
      if (t[n]) t[n].click();
    }, i);
    await wait(page, 800);
  }

  // story filter + detail
  await page.goto(BASE + '/impact/', { waitUntil: 'load' });
  await wait(page, 600);
  await scrollThrough(page, 2, 300);
  await page.evaluate(() => { const b = document.querySelector('[data-filter], .filter-tab'); if (b) b.click(); });
  await wait(page, 700);

  // language switch zh -> ru -> back to en
  for (const lang of ['zh', 'ru', 'en']) {
    await page.goto(BASE + '/' + (lang === 'en' ? '' : lang + '/'), { waitUntil: 'load' });
    await wait(page, 900);
    await scrollThrough(page, 2, 260);
  }

  // contact form draft
  await page.goto(BASE + '/contact/', { waitUntil: 'load' });
  await wait(page, 500);
  await page.evaluate(() => {
    const n = document.querySelector('#contact-name, input[name="name"], input');
    if (n) { n.value = 'SYC partner enquiry'; n.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await wait(page, 900);
});

const mobile = await record('mobile', { width: 390, height: 844 }, async (page) => {
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(page, 1200);
  await scrollThrough(page, 8, 300);
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(page, 400);
  await page.evaluate(() => { const b = document.querySelector('.menu-toggle'); if (b) b.click(); });
  await wait(page, 900);
  await page.evaluate(() => { const b = document.querySelector('.menu-toggle'); if (b) b.click(); });
  await wait(page, 500);
  for (const p of ['/network/', '/people/', '/ai/', '/impact/']) {
    await page.goto(BASE + p, { waitUntil: 'load' });
    await wait(page, 700);
    await scrollThrough(page, 3, 280);
  }
});

console.log(JSON.stringify({ desktop, mobile }));
await browser.close();
