/**
 * V14 local QA.
 *
 * Serves the built `dist/` (run `python3 -m http.server 8099 -d dist` first) and checks
 * every V14 storytelling page at the six widths required by the delivery pack:
 *   1440 / 1280 / 1024 / 768 / 390 / 360
 *
 * Per width it records: horizontal overflow, JS errors, broken images (after scrolling
 * the page so lazy images load), the presence of each V14 block, and whether V13 tokens
 * and header metrics are unchanged. Home screenshots are written to
 * `screenshots/v14-local/`.
 */
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:8099';
const WIDTHS = [
  [1440, 1000],
  [1280, 900],
  [1024, 820],
  [768, 900],
  [390, 844],
  [360, 780],
];
const PAGES = [
  ['/', 'home-en'],
  ['/zh/', 'home-zh'],
  ['/fr/', 'home-fr'],
  ['/de/', 'home-de'],
  ['/ru/', 'home-ru'],
  ['/about/', 'about-en'],
  ['/network/', 'network-en'],
  ['/partnerships/', 'partners-en'],
  ['/impact/', 'work-en'],
  ['/ai/', 'ai-en'],
  ['/contact/', 'contact-en'],
  ['/people/', 'people-en'],
];
const BLOCKS = [
  '.v14-hero-media',
  '.v14-motion',
  '.v14-pulse',
  '.v14-voices',
  '.v14-moments',
  '.v14-mosaicsec',
  '.v14-netpulse',
];

await mkdir('screenshots/v14-local', { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const rows = [];

for (const [url, label] of PAGES) {
  for (const [w, h] of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(180);

    // Load every lazy image before measuring, so "broken" means broken.
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.8);
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 120));
    });
    await page.waitForTimeout(180);

    const m = await page.evaluate((blocks) => {
      const html = document.documentElement;
      const cs = getComputedStyle(html);
      const imgs = Array.from(document.querySelectorAll('img'));
      const broken = imgs
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.getAttribute('src'))
        .slice(0, 5);
      const present = blocks.filter((sel) => document.querySelector(sel));
      // Any element wider than the viewport is the actual overflow source.
      let widest = null;
      if (html.scrollWidth > window.innerWidth) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.right > window.innerWidth + 1 && r.width > 0) {
            widest = { tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), right: Math.round(r.right) };
            break;
          }
        }
      }
      return {
        docW: html.scrollWidth,
        vw: window.innerWidth,
        navy: cs.getPropertyValue('--v13-navy').trim(),
        headerH: Math.round(document.querySelector('.header')?.getBoundingClientRect().height || 0),
        images: imgs.length,
        broken,
        present,
        widest,
        fontH1: document.querySelector('h1') ? Math.round(parseFloat(getComputedStyle(document.querySelector('h1')).fontSize)) : 0,
      };
    }, BLOCKS);

    rows.push({
      page: label,
      url,
      w,
      overflowPx: Math.max(0, m.docW - m.vw),
      overflowSource: m.widest,
      errors: errors.length,
      errorText: errors.slice(0, 3),
      images: m.images,
      broken: m.broken,
      blocks: m.present,
      headerH: m.headerH,
      navy: m.navy,
      fontH1: m.fontH1,
    });

    if (w === 1440 || w === 390) {
      // Force every image to load and decode, otherwise full-page captures show
      // empty plates for lazy images that were never in view.
      await page.evaluate(async () => {
        const imgs = Array.from(document.images);
        imgs.forEach((img) => img.setAttribute('loading', 'eager'));
        await Promise.all(
          imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; })))
        );
        await Promise.all(imgs.map((img) => (img.decode ? img.decode().catch(() => {}) : null)));
        document.querySelectorAll('[data-v14-reveal], .v13-reveal').forEach((el) => el.classList.add('is-revealed', 'is-in'));
      });
      await page.waitForTimeout(320);
      await page.screenshot({ path: `screenshots/v14-local/${label}-${w}-full.png`, fullPage: true });
      await page.screenshot({ path: `screenshots/v14-local/${label}-${w}-fold.png` });
    }
    await page.close();
  }
}

await browser.close();

const summary = {
  pages: PAGES.length,
  widths: WIDTHS.map((x) => x[0]),
  checks: rows.length,
  overflow: rows.filter((r) => r.overflowPx > 0),
  jsErrors: rows.filter((r) => r.errors > 0),
  brokenImages: rows.filter((r) => r.broken.length > 0),
  headerHeights: [...new Set(rows.map((r) => `${r.w}:${r.headerH}`))].sort(),
  navy: [...new Set(rows.map((r) => r.navy))],
  blocksOnHome: rows.filter((r) => r.page.startsWith('home') && r.w === 1440).map((r) => `${r.page}:${r.blocks.length}`),
};
await writeFile('temp/v14_qa.json', JSON.stringify({ summary, rows }, null, 2));
console.log(JSON.stringify(summary, null, 2));
