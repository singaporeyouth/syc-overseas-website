// V18 walkthrough recorder: CDP screencast -> JPEG frames -> timed VP8 webm -> H.264 mp4.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const BASE = process.env.V18_SITE || 'http://127.0.0.1:4400';
const OUT = 'screenshots/v18-interaction';
const FFMPEG = process.env.FFMPEG_BIN
  || `${process.env.MARVIS_RUNTIME_PY || '/Users/will/Library/Application Support/com.tencent.mac.marvis/components/MarvisAgent/Versions/1.0.0.10530/runtime/python311'}/lib/python3.11/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v9.0`;
fs.mkdirSync(OUT, { recursive: true });
const wait = (p, ms) => p.waitForTimeout(ms);

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--hide-scrollbars', '--force-device-scale-factor=1'],
});

async function capture(label, viewport, script) {
  const frameDir = path.join(OUT, `frames-${label}`);
  fs.rmSync(frameDir, { recursive: true, force: true });
  fs.mkdirSync(frameDir, { recursive: true });

  const ctx = await browser.newContext({ viewport, isMobile: label === 'mobile', hasTouch: label === 'mobile', deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const stamps = [];
  let idx = 0;
  cdp.on('Page.screencastFrame', async (ev) => {
    const n = idx++;
    fs.writeFileSync(path.join(frameDir, `f${String(n).padStart(5, '0')}.jpg`), Buffer.from(ev.data, 'base64'));
    stamps.push({ n, t: ev.metadata.timestamp });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }); } catch { /* closed */ }
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });

  await script(page);
  await wait(page, 600);
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();

  // timed concat list so playback follows real event timing
  const list = [];
  const total = stamps.length;
  for (let i = 0; i < total; i++) {
    const start = stamps[i].t;
    const end = i + 1 < total ? stamps[i + 1].t : start + 0.12;
    const dur = Math.min(Math.max(end - start, 0.04), 0.8);
    list.push(`file 'f${String(i).padStart(5, '0')}.jpg'`, `duration ${dur.toFixed(3)}`);
  }
  if (total) list.push(`file 'f${String(total - 1).padStart(5, '0')}.jpg'`);
  fs.writeFileSync(path.join(frameDir, 'list.txt'), list.join('\n') + '\n');

  const webm = path.join(OUT, label === 'mobile' ? 'v18-mobile-walkthrough.webm' : 'v18-desktop-walkthrough.webm');
  const fps = Math.min(24, Math.max(10, Math.round(total / 60)));
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2',
    '-framerate', String(fps), '-i', path.join(frameDir, 'f%05d.jpg'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v', 'libvpx', '-b:v', '2600k', '-qmin', '4', '-qmax', '24', '-an', webm], { stdio: 'inherit' });

  // H.264 mp4 via macOS AVFoundation (preserves aspect, broadly playable)
  const mp4 = webm.replace(/\.webm$/, '.mp4');
  execFileSync(FFMPEG, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2',
    '-framerate', String(fps), '-i', path.join(frameDir, 'f%05d.jpg'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'medium',
    '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], { stdio: 'inherit' });
  fs.rmSync(frameDir, { recursive: true, force: true });
  return { label, frames: total, webm, mp4: fs.existsSync(mp4) ? mp4 : null };
}

async function scroll(page, steps, pause) {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, 640); await wait(page, pause); }
}

const desktop = await capture('desktop', { width: 1440, height: 900 }, async (page) => {
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(page, 1400);
  await scroll(page, 7, 340);
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(page, 500);
  await page.evaluate(() => { const s = document.querySelector('select'); if (s) { s.selectedIndex = Math.min(2, s.options.length - 1); s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await wait(page, 1400);
  for (const p of ['/about/', '/network/', '/people/', '/impact/', '/ai/', '/partnerships/', '/contact/']) {
    await page.goto(BASE + p, { waitUntil: 'load' });
    await wait(page, 800);
    await scroll(page, 3, 300);
  }
  await page.goto(BASE + '/ai/', { waitUntil: 'load' });
  await wait(page, 700);
  for (const i of [1, 3, 5]) {
    await page.evaluate((n) => { const t = document.querySelectorAll('[data-topic], .topic-tab, .area-tab'); if (t[n]) t[n].click(); }, i);
    await wait(page, 900);
  }
  for (const lang of ['zh', 'ru', 'en']) {
    await page.goto(BASE + '/' + (lang === 'en' ? '' : lang + '/'), { waitUntil: 'load' });
    await wait(page, 1000);
    await scroll(page, 2, 300);
  }
  await page.goto(BASE + '/contact/', { waitUntil: 'load' });
  await wait(page, 600);
  await page.evaluate(() => { const n = document.querySelector('input, textarea'); if (n) { n.focus(); n.value = 'Partnership enquiry — SYC'; n.dispatchEvent(new Event('input', { bubbles: true })); } });
  await wait(page, 1000);
});

const mobile = await capture('mobile', { width: 390, height: 844 }, async (page) => {
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await wait(page, 1400);
  await scroll(page, 8, 320);
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(page, 500);
  await page.evaluate(() => { const b = document.querySelector('.menu-toggle, #mobileToggle, .nav-toggle'); if (b) b.click(); });
  await wait(page, 1100);
  await page.evaluate(() => { const b = document.querySelector('.menu-toggle, #mobileToggle, .nav-toggle'); if (b) b.click(); });
  await wait(page, 600);
  for (const p of ['/network/', '/people/', '/ai/', '/impact/', '/contact/']) {
    await page.goto(BASE + p, { waitUntil: 'load' });
    await wait(page, 800);
    await scroll(page, 3, 300);
  }
});

console.log(JSON.stringify({ desktop, mobile }, null, 1));
await browser.close();
