// V18.4 interaction recordings on the live site (desktop + mobile).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = process.env.V184_SITE || 'https://www.singaporeyouth.com';
const OUT = process.env.V184_OUT || 'output/v184-live';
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
  const target = path.join(OUT, `V18.4_${label}_interaction.webm`);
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

const desktopScript = async (page) => {
  await page.goto(BASE + '/partnerships/', { waitUntil: 'load' });
  await wait(page, 1200);
  await page.evaluate(() => document.querySelector('.syc-agenda')?.scrollIntoView({ block: 'center' }));
  await wait(page, 900);
  for (const r of ['europe', 'africa', 'north-america', 'asia']) {
    await page.click(`.sca-region-tabs button[data-region="${r}"]`);
    await wait(page, 900);
  }
  const opts = await page.$$eval('[data-country-select] option', (o) => o.slice(0, 4).map((x) => x.value));
  for (const iso of opts) {
    await page.selectOption('[data-country-select]', iso);
    await wait(page, 800);
  }
  for (const a of ['university', 'community', 'industry', 'city', 'digital', 'venture']) {
    await page.click(`.sca-theme-grid button[data-area="${a}"]`);
    await wait(page, 750);
  }
  await page.click('.sca-map-point[data-country="SG"]', { force: true });
  await wait(page, 900);
  await page.click('.sca-region-tabs button[data-region="europe"]');
  await wait(page, 600);
  const cta = await page.getAttribute('[data-contact]', 'href');
  await page.goto(BASE + cta, { waitUntil: 'load' });
  await wait(page, 1200);
  await page.evaluate(() => document.getElementById('enquiry')?.scrollIntoView({ block: 'center' }));
  await wait(page, 1500);
};

const mobileScript = async (page) => {
  await page.goto(BASE + '/partnerships/', { waitUntil: 'load' });
  await wait(page, 1300);
  await page.evaluate(() => document.querySelector('.syc-agenda')?.scrollIntoView({ block: 'start' }));
  await wait(page, 900);
  await page.click('.sca-region-tabs button[data-region="europe"]');
  await wait(page, 900);
  await page.selectOption('[data-country-select]', 'DE');
  await wait(page, 800);
  await page.click('.sca-theme-grid button[data-area="digital"]');
  await wait(page, 1000);
  await page.evaluate(() => document.querySelector('[data-contact]')?.scrollIntoView({ block: 'center' }));
  await wait(page, 1200);
};

const out = [];
out.push(await record('desktop', { width: 1440, height: 900 }, desktopScript));
out.push(await record('mobile', { width: 390, height: 844 }, mobileScript));

// convert to mp4 for easy playback
for (const f of out) {
  try {
    execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-i', f, f.replace(/\.webm$/, '.mp4')]);
  } catch (e) {
    console.log('ffmpeg skipped for', f);
  }
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
