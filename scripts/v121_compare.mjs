/**
 * V12.1 before/after height comparison: builds against the V12 baseline server
 * (8098) and the V12.1 server (8099) for all five languages and eight pages.
 *   node scripts/v121_compare.mjs
 */
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BEFORE = 'http://127.0.0.1:8098';
const AFTER = 'http://127.0.0.1:8099';
const LANGS = [['en', ''], ['zh', '/zh'], ['fr', '/fr'], ['de', '/de'], ['ru', '/ru']];
const PAGES = [['home', ''], ['about', '/about'], ['network', '/network'], ['people', '/people'], ['ai', '/ai'], ['impact', '/impact'], ['partnerships', '/partnerships'], ['contact', '/contact']];

const browser = await chromium.launch({ executablePath: CHROME });
const rows = [];
for (const [lang, prefix] of LANGS) {
  for (const [page, suffix] of PAGES) {
    const path = `${prefix}${suffix}/`.replace(/\/$/, '/') || '/';
    const out = { lang, page };
    for (const [key, base] of [['before', BEFORE], ['after', AFTER]]) {
      const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      try {
        await tab.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await tab.waitForTimeout(250);
        out[key] = await tab.evaluate(() => document.body.scrollHeight);
      } catch {
        out[key] = null;
      }
      await tab.close();
    }
    rows.push(out);
  }
}
await browser.close();

const table = rows.map((r) => ({ ...r, delta: r.before && r.after ? r.after - r.before : null, pct: r.before && r.after ? Math.round(((r.after - r.before) / r.before) * 1000) / 10 : null }));
writeFileSync('temp/v121_compare.json', JSON.stringify(table, null, 1));
for (const r of table) console.log(`${r.lang.padEnd(3)}${r.page.padEnd(13)}${String(r.before).padStart(6)} -> ${String(r.after).padStart(6)}  ${r.delta >= 0 ? '+' : ''}${r.delta ?? '-'} (${r.pct ?? '-'}%)`);
