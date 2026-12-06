/**
 * V12.1 five-language, eight-page screenshot pass.
 *   PATH=~/.nvm/versions/node/v24.18.0/bin:$PATH node scripts/v121_pages.mjs [baseUrl] [outDir]
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = (process.argv[2] || 'http://127.0.0.1:8099').replace(/\/$/, '');
const OUT = process.argv[3] || 'screenshots/v121-pages';
const LANGS = [
  ['en', ''],
  ['zh', '/zh'],
  ['fr', '/fr'],
  ['de', '/de'],
  ['ru', '/ru'],
];
const PAGES = [
  ['home', ''],
  ['about', '/about'],
  ['network', '/network'],
  ['people', '/people'],
  ['ai', '/ai'],
  ['impact', '/impact'],
  ['partnerships', '/partnerships'],
  ['contact', '/contact'],
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const rows = [];

for (const [lang, prefix] of LANGS) {
  for (const [name, suffix] of PAGES) {
    const url = `${BASE}${prefix}${suffix}/`.replace(/\/+/g, '/').replace(':/', '://');
    const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e)));
    let status = 0;
    try {
      const res = await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      status = res?.status() ?? 0;
      await tab.waitForTimeout(350);
      const info = await tab.evaluate(() => ({
        h: document.body.scrollHeight,
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        h1: (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim(),
        title: document.title,
        lang: document.documentElement.lang,
        fallbackChars: 0,
      }));
      await tab.screenshot({ path: `${OUT}/${name}-${lang}.png`, fullPage: true });
      rows.push({ lang, page: name, url: url.replace(BASE, '') || '/', status, ...info, jsErrors: errors.length });
    } catch (err) {
      rows.push({ lang, page: name, url, status, error: String(err).slice(0, 120) });
    }
    await tab.close();
  }
}

await browser.close();
const fs = await import('node:fs');
fs.writeFileSync('temp/v121_pages.json', JSON.stringify({ base: BASE, rows }, null, 1));
const bad = rows.filter((r) => r.status !== 200 || r.jsErrors || r.overflow > 1 || r.error);
console.log(`captured ${rows.length} screenshots, problems: ${bad.length}`);
if (bad.length) console.log(JSON.stringify(bad.slice(0, 6)));
