import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://www.singaporeyouth.com';
const OUT = 'screenshots/v18-live';
const LANGS = ['en', 'zh', 'fr', 'de', 'ru'];
const PAGES = [
  ['home', '/'], ['about', '/about/'], ['network', '/network/'], ['people', '/people/'],
  ['impact', '/impact/'], ['ai', '/ai/'], ['partnerships', '/partnerships/'], ['contact', '/contact/'],
];
const url = (lang, route) => BASE + (lang === 'en' ? '' : '/' + lang) + route;

fs.mkdirSync(path.join(OUT, 'desktop'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'mobile'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'compare'), { recursive: true });

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const report = { checkedAt: new Date().toISOString(), routes: [], problems: [] };

// 1) five-language live route + runtime check
for (const lang of LANGS) {
  for (const [key, route] of PAGES) {
    const target = url(lang, route);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    const failed = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('requestfailed', (r) => failed.push(r.url().slice(0, 120)));
    const resp = await page.goto(target, { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(900);
    const state = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      title: document.title,
      hasV18: !!document.querySelector('link[href*="v18/style.css"]'),
      dataset: (document.querySelector('script[src*="data-"]')?.getAttribute('src')) || '',
      previewFlag: window.SYC_DATA ? window.SYC_DATA.preview : null,
      countryRows: window.SYC_DATA?.countries?.length ?? 0,
      styleSheets: document.querySelectorAll('link[rel="stylesheet"]').length,
      bg: getComputedStyle(document.body).backgroundColor,
      mainHeight: document.querySelector('main')?.getBoundingClientRect().height | 0,
      navItems: document.querySelectorAll('.nav a, nav a').length,
    }));
    report.routes.push({ lang, page: key, url: target, status: resp.status(), ...state, errors: errors.length, failed: failed.length });
    if (resp.status() !== 200) report.problems.push(`${target} status ${resp.status()}`);
    if (state.lang !== lang) report.problems.push(`${target} html lang=${state.lang}`);
    if (!state.hasV18) report.problems.push(`${target} missing v18 stylesheet`);
    if (!state.dataset.includes(`data-${lang}.js`)) report.problems.push(`${target} dataset ${state.dataset}`);
    if (state.previewFlag !== false) report.problems.push(`${target} preview flag ${state.previewFlag}`);
    if (state.countryRows !== 36) report.problems.push(`${target} countries ${state.countryRows}`);
    if (errors.length) report.problems.push(`${target} console errors ${errors.length}: ${errors[0]}`);
    await ctx.close();
  }
}

// 2) live screenshots: 8 pages, desktop + mobile (English) with full-page capture
for (const [vw, vh, kind] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const [key, route] of PAGES) {
    await page.goto(url('en', route), { waitUntil: 'load', timeout: 45000 });
    await page.waitForTimeout(700);
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.body.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, kind, `v18-${key}-${kind}.png`), fullPage: true });
  }
  await ctx.close();
}

// 3) live home vs approved design (desktop + mobile)
const designDir = 'temp/v18pack/reference';
const shots = [
  ['desktop', 'v18-home-desktop.png', path.join(designDir, 'APPROVED_HOME.png'), path.join(OUT, 'compare', 'home-desktop-vs-approved.png')],
  ['mobile', 'v18-home-mobile.png', path.join(designDir, 'APPROVED_HOME_mobile.png'), path.join(OUT, 'compare', 'home-mobile-vs-approved.png')],
];
report.compare = [];
for (const [kind, file, design, out] of shots) {
  const shot = path.join(OUT, kind, file);
  if (!fs.existsSync(design)) { report.compare.push({ kind, status: 'design-missing' }); continue; }
  report.compare.push({ kind, live: shot, design, out });
}

fs.writeFileSync('temp/v18_live_report.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify({ checks: report.routes.length, problems: report.problems.slice(0, 15), problemCount: report.problems.length }, null, 1));
await browser.close();
