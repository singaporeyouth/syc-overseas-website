/**
 * V13 live verification against www.singaporeyouth.com.
 * 40 pages (5 languages x 8 pages): status / overflow / JS errors / canonical /
 * hreflang, plus V13 design metrics (header height, logo box, hero H1 size,
 * design token, card radius) and live screenshots at 1440 and 390.
 *   node scripts/v13_live.mjs
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://www.singaporeyouth.com';
const LANGS = [['en', ''], ['zh', '/zh'], ['fr', '/fr'], ['de', '/de'], ['ru', '/ru']];
const PAGES = ['', 'about/', 'network/', 'people/', 'ai/', 'impact/', 'partnerships/', 'contact/'];
const OUT = 'screenshots/v13-live';
mkdirSync(OUT, { recursive: true });
mkdirSync('temp', { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const rows = [];
const errors = [];

const measure = () => {
  const root = getComputedStyle(document.documentElement);
  const header = document.querySelector('.header');
  const logo = document.querySelector('.brand-logo');
  const h1 = document.querySelector('h1');
  const card = document.querySelector('.v10-path, .v11-action-card, .v13-card, article');
  const cs = card ? getComputedStyle(card) : null;
  return {
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
    logo: logo ? Math.round(logo.getBoundingClientRect().height) : 0,
    h1: h1 ? Math.round(parseFloat(getComputedStyle(h1).fontSize)) : 0,
    navy: root.getPropertyValue('--v13-navy').trim(),
    container: getComputedStyle(document.querySelector('.wrap') || document.body).maxWidth,
    cardRadius: cs ? cs.borderRadius : '',
    overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
    canonical: document.querySelector('link[rel=canonical]')?.href || '',
    hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].length,
  };
};

for (const [lang, prefix] of LANGS) {
  for (const page of PAGES) {
    const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
    const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const jsErrors = [];
    tab.on('pageerror', (e) => jsErrors.push(String(e)));
    let res;
    try {
      res = await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await tab.waitForTimeout(400);
    } catch (e) {
      errors.push({ url, error: String(e).slice(0, 120) });
      rows.push({ lang, page: page || 'home', url, status: 'nav-error' });
      await tab.close();
      continue;
    }
    rows.push({ lang, page: page || 'home', url, status: res?.status() || 0, ...(await tab.evaluate(measure)), jsErrors });
    if (page === '' || page === 'about/' || page === 'ai/') {
      await tab.screenshot({ path: `${OUT}/${lang}-${page ? page.replace('/', '') : 'home'}-1440.png`, fullPage: false });
      await tab.screenshot({ path: `${OUT}/${lang}-${page ? page.replace('/', '') : 'home'}-full.png`, fullPage: true });
    }
    await tab.close();
  }
}

// mobile pass
const mobile = [];
for (const [lang, prefix] of LANGS) {
  for (const page of ['', 'network/', 'people/', 'contact/']) {
    const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
    const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await tab.waitForTimeout(350);
      const m = await tab.evaluate(measure);
      mobile.push({ url, overflow: m.overflow, headerHeight: m.headerHeight, logo: m.logo, broken: m.broken });
    } catch (e) {
      mobile.push({ url, error: String(e).slice(0, 80) });
    }
    await tab.close();
  }
  if (lang === 'en') {
    const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await tab.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
    await tab.waitForTimeout(400);
    await tab.screenshot({ path: `${OUT}/en-home-390-full.png`, fullPage: true });
    await tab.close();
  }
}

// header top vs scrolled state on the live home page
const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await tab.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' });
await tab.waitForTimeout(500);
const snap = () => {
  const h = document.querySelector('.header');
  const cs = getComputedStyle(h);
  return { cls: h.className, bg: cs.backgroundColor, shadow: cs.boxShadow, blur: cs.backdropFilter };
};
const headerTop = await tab.evaluate(snap);
await tab.evaluate(() => window.scrollTo(0, 600));
await tab.waitForTimeout(500);
const headerScrolled = await tab.evaluate(snap);
await tab.screenshot({ path: `${OUT}/header-scrolled-1440.png` });
await tab.evaluate(() => window.scrollTo(0, 0));
await tab.waitForTimeout(400);
await tab.screenshot({ path: `${OUT}/header-top-1440.png` });
await tab.close();

await browser.close();

const report = {
  checkedAt: new Date().toISOString(),
  summary: {
    total: rows.length,
    ok: rows.filter((r) => r.status === 200).length,
    notOk: rows.filter((r) => r.status !== 200).map((r) => `${r.lang}/${r.page}:${r.status}`),
    overflow: rows.filter((r) => r.overflow > 0).map((r) => `${r.lang}/${r.page}:${r.overflow}`),
    broken: rows.filter((r) => r.broken > 0).map((r) => `${r.lang}/${r.page}`),
    jsErrors: rows.filter((r) => r.jsErrors?.length).map((r) => `${r.lang}/${r.page}`),
    noCanonical: rows.filter((r) => !r.canonical).map((r) => `${r.lang}/${r.page}`),
    noHreflang: rows.filter((r) => r.hreflang < 5).map((r) => `${r.lang}/${r.page}`),
    headerHeights: [...new Set(rows.map((r) => `${r.lang}:${r.headerHeight}`))],
    logoHeights: [...new Set(rows.map((r) => `${r.lang}:${r.logo}`))],
    h1Sizes: [...new Set(rows.map((r) => `${r.lang}:${r.h1}`))],
    tokens: [...new Set(rows.map((r) => r.navy))],
    containers: [...new Set(rows.map((r) => r.container))],
    cardRadii: [...new Set(rows.map((r) => r.cardRadius))],
  },
  headerTop,
  headerScrolled,
  mobile,
  errors,
};
writeFileSync('temp/v13_live.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify({ summary: report.summary, headerTop, headerScrolled, mobile, errors }, null, 1));
