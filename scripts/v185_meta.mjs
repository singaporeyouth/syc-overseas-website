// V18.5 cross-language metadata audit. Usage: node scripts/v185_meta.mjs [baseUrl] [outJson]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const BASE = process.argv[2] || 'https://www.singaporeyouth.com';
const OUT = process.argv[3] || 'output/v185-live/meta.json';
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
const LANGS = ['', '/zh', '/fr', '/de', '/ru'];
const PAGES = ['/', '/about/', '/network/', '/people/', '/impact/', '/ai/', '/partnerships/', '/contact/'];
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const rows = {};
for (const p of PAGES) {
  rows[p] = {};
  for (const lg of LANGS) {
    await page.goto(BASE + lg + p, { waitUntil: 'load' });
    rows[p][lg ? lg.replace('/', '') : 'en'] = await page.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.content || '',
      ogTitle: document.querySelector('meta[property="og:title"]')?.content || '',
      ogDesc: document.querySelector('meta[property="og:description"]')?.content || '',
      ogLocale: document.querySelector('meta[property="og:locale"]')?.content || '',
      ogUrl: document.querySelector('meta[property="og:url"]')?.content || '',
      tw: document.querySelector('meta[name="twitter:card"]')?.content || '',
      canonical: document.querySelector('link[rel="canonical"]')?.href || '',
      htmlLang: document.documentElement.lang,
      h1: document.querySelector('h1')?.innerText.replace(/\s+/g, ' ').trim() || '',
    }));
  }
}
const same = {};
for (const p of PAGES) for (const k of ['title', 'desc', 'ogTitle', 'ogDesc']) {
  const en = rows[p].en[k];
  if (!en) continue;
  const dups = ['zh', 'fr', 'de', 'ru'].filter((lg) => rows[p][lg] && rows[p][lg][k] === en);
  if (dups.length) (same[p] ||= []).push({ field: k, sameAs: dups, value: en.slice(0, 90) });
}
const out = { rows, untranslated: same };
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
for (const p of PAGES) {
  console.log('##', p);
  for (const lg of ['en', 'zh', 'fr', 'de', 'ru']) console.log(' ', lg, '|', rows[p][lg].title, '|', rows[p][lg].ogLocale, '|', rows[p][lg].htmlLang);
}
console.log('UNTRANSLATED:', JSON.stringify(same, null, 1));
await browser.close();
