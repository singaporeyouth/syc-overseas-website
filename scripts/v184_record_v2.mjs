// V18.4 interaction recordings on the live site (desktop + mobile).
// Playwright-core video muxing is unavailable in this environment, so frames are captured
// during the scripted walkthrough and assembled to MP4 with ffmpeg.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = process.env.V184_SITE || 'https://www.singaporeyouth.com';
const OUT = process.env.V184_OUT || 'output/v184-live';
const TMP = process.env.V184_TMP || 'temp/v184rec';
fs.mkdirSync(OUT, { recursive: true });
const wait = (p, ms) => p.waitForTimeout(ms);

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--force-device-scale-factor=1'],
});

async function record(label, viewport, script, fps = 4) {
  const ctx = await browser.newContext({
    viewport,
    isMobile: label === 'mobile',
    hasTouch: label === 'mobile',
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const dir = path.join(TMP, `frames-${label}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
  let stop = false;
  let n = 0;
  const cap = (async () => {
    while (!stop) {
      try {
        await page.screenshot({ path: path.join(dir, `${String(n).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 82 });
        n += 1;
      } catch { /* page transitioning */ }
      await new Promise((r) => setTimeout(r, 1000 / fps));
    }
  })();
  await script(page);
  stop = true;
  await cap;
  await ctx.close();
  const mp4 = path.join(OUT, `V18.4_${label}_interaction.mp4`);
  execFileSync('/opt/homebrew/bin/ffmpeg', [
    '-y', '-loglevel', 'error', '-framerate', String(fps),
    '-i', path.join(dir, '%05d.jpg'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=12',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', mp4,
  ]);
  return { label, frames: n, mp4, bytes: fs.statSync(mp4).size };
}

const desktopScript = async (page) => {
  await page.goto(BASE + '/partnerships/', { waitUntil: 'load' });
  await wait(page, 1500);
  await page.evaluate(() => document.querySelector('.syc-agenda')?.scrollIntoView({ block: 'center' }));
  await wait(page, 1200);
  for (const r of ['europe', 'africa', 'north-america', 'south-america', 'oceania', 'middle-east', 'asia']) {
    await page.click(`.sca-region-tabs button[data-region="${r}"]`);
    await wait(page, 1100);
  }
  const opts = await page.$$eval('[data-country-select] option', (o) => o.slice(0, 4).map((x) => x.value));
  for (const iso of opts) {
    await page.selectOption('[data-country-select]', iso);
    await wait(page, 950);
  }
  for (const a of ['university', 'community', 'industry', 'city', 'digital', 'venture']) {
    await page.click(`.sca-theme-grid button[data-area="${a}"]`);
    await wait(page, 900);
  }
  await page.click('.sca-map-point[data-country="SG"]', { force: true });
  await wait(page, 1100);
  await page.click('.sca-region-tabs button[data-region="europe"]');
  await wait(page, 900);
  await page.click('.sca-theme-grid button[data-area="digital"]');
  await wait(page, 900);
  const cta = await page.getAttribute('[data-contact]', 'href');
  await page.goto(BASE + cta, { waitUntil: 'load' });
  await wait(page, 1600);
  await page.evaluate(() => document.getElementById('enquiry')?.scrollIntoView({ block: 'center' }));
  await wait(page, 1800);
  await page.evaluate(() => window.scrollBy(0, 260));
  await wait(page, 1200);
};

const mobileScript = async (page) => {
  await page.goto(BASE + '/partnerships/', { waitUntil: 'load' });
  await wait(page, 1600);
  await page.evaluate(() => document.querySelector('.syc-agenda')?.scrollIntoView({ block: 'start' }));
  await wait(page, 1200);
  await page.click('.sca-region-tabs button[data-region="europe"]');
  await wait(page, 1100);
  await page.selectOption('[data-country-select]', 'DE');
  await wait(page, 1000);
  await page.click('.sca-theme-grid button[data-area="digital"]');
  await wait(page, 1100);
  await page.evaluate(() => document.querySelector('[data-contact]')?.scrollIntoView({ block: 'center' }));
  await wait(page, 1400);
};

const out = [];
out.push(await record('desktop', { width: 1440, height: 900 }, desktopScript));
out.push(await record('mobile', { width: 390, height: 844 }, mobileScript));
console.log(JSON.stringify(out, null, 1));
await browser.close();
