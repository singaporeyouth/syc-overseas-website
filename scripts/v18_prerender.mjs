// Prerender the V18 single-page prototype into per-route static HTML fragments.
// The resulting fragments are baked into Astro pages, so the deployed site serves real
// server-rendered HTML for every route/locale while keeping V18's exact markup + CSS.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.V18_BASE || 'http://127.0.0.1:4398';
const LANGS = ['en', 'zh', 'fr', 'de', 'ru'];
const PAGES = [
  ['home', '/'],
  ['about', '/about/'],
  ['network', '/network/'],
  ['people', '/people/'],
  ['impact', '/impact/'],
  ['ai', '/ai/'],
  ['partnerships', '/partnerships/'],
  ['contact', '/contact/'],
];
// prototype internal page keys differ from public routes for teams/work
const pageKey = { home: 'home', about: 'about', network: 'network', people: 'teams', impact: 'work', ai: 'ai', partnerships: 'partners', contact: 'contact' };
const OUT = 'src/content/v18/rendered';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const seo = {};
const report = [];
for (const lang of LANGS) {
  seo[lang] = {};
  for (const [key, route] of PAGES) {
    const url = BASE + (lang === 'en' ? '' : '/' + lang) + route;
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(350);
    const data = await page.evaluate(() => ({
      html: document.getElementById('app').innerHTML,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      lang: document.documentElement.lang,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      sections: document.querySelectorAll('main > section').length,
      broken: [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length,
    }));
    const file = path.join(OUT, `${lang}.${key}.html`);
    fs.writeFileSync(file, data.html);
    seo[lang][key] = { title: data.title, description: data.description, lang: data.lang };
    report.push({ lang, page: key, route, bytes: data.html.length, sections: data.sections, broken: data.broken, h1: data.h1 });
  }
}
fs.writeFileSync('src/content/v18/seo.json', JSON.stringify(seo, null, 1));
fs.writeFileSync('temp/v18_prerender_report.json', JSON.stringify({ report, errors }, null, 1));
console.log(JSON.stringify({ routes: report.length, brokenImages: report.reduce((a, r) => a + r.broken, 0), jsErrors: errors.slice(0, 5), totalErrors: errors.length }, null, 1));
await browser.close();
