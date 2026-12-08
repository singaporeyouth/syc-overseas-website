/**
 * V14 live verification against www.singaporeyouth.com.
 * 40 pages (5 languages x 8 pages): status / overflow / JS errors / broken
 * images / canonical / hreflang, plus V14 module presence (hero collage,
 * Community in Motion, Global Pulse, Community Voices, Moments, Partner mosaic,
 * Network pulse), design tokens, and live screenshots.
 *   node scripts/v14_live.mjs
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://www.singaporeyouth.com';
const LANGS = [['en', ''], ['zh', '/zh'], ['fr', '/fr'], ['de', '/de'], ['ru', '/ru']];
const PAGES = ['', 'about/', 'network/', 'people/', 'ai/', 'impact/', 'partnerships/', 'contact/'];
const OUT = 'screenshots/v14-live';
mkdirSync(OUT, { recursive: true });
mkdirSync('temp', { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const CKPT = 'temp/v14_live_ckpt.json';
const errors = [];
let state = { rows: [], mobile: [] };
if (existsSync(CKPT)) {
  try {
    state = JSON.parse(readFileSync(CKPT, 'utf8'));
  } catch {
    state = { rows: [], mobile: [] };
  }
}
const rows = state.rows;
const mobile = state.mobile;
const saveCkpt = () => writeFileSync(CKPT, JSON.stringify({ rows, mobile }));
const seen = new Set(rows.map((r) => r.url));

const measure = () => {
  const has = (sel) => !!document.querySelector(sel);
  const root = getComputedStyle(document.documentElement);
  const header = document.querySelector('.header');
  const logo = document.querySelector('.brand-logo');
  return {
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
    logo: logo ? Math.round(logo.getBoundingClientRect().height) : 0,
    navy: root.getPropertyValue('--v13-navy').trim(),
    overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
    canonical: document.querySelector('link[rel=canonical]')?.href || '',
    hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].length,
    v14: {
      heroCollage: has('.v14-hero-media'),
      motion: has('#v14-motion, .v14-motion') || has('[data-v14-module="motion"]'),
      pulse: has('.v14-pulse-inner'),
      voices: has('.v14-voice-grid'),
      moments: has('.v14-moment-row'),
      mosaic: has('.v14-mosaicsec'),
      netpulse: has('.v14-netpulse'),
      trust: has('.v14-trust-label'),
      reveal: document.querySelectorAll('[data-v14-reveal]').length,
    },
  };
};

for (const [lang, prefix] of LANGS) {
  for (const page of PAGES) {
    const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
    if (seen.has(url)) continue;
    const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const jsErrors = [];
    tab.on('pageerror', (e) => jsErrors.push(String(e)));
    let res;
    try {
      res = await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await tab.waitForTimeout(420);
    } catch (e) {
      errors.push({ url, error: String(e).slice(0, 120) });
      rows.push({ lang, page: page || 'home', url, status: 'nav-error' });
      await tab.close();
      continue;
    }
    rows.push({ lang, page: page || 'home', url, status: res?.status() || 0, ...(await tab.evaluate(measure)), jsErrors });
    saveCkpt();
    if (['', 'about/', 'partnerships/'].includes(page)) {
      const name = page ? page.replace('/', '') : 'home';
      await tab.screenshot({ path: `${OUT}/${lang}-${name}-1440.png` });
      await tab.screenshot({ path: `${OUT}/${lang}-${name}-1440-full.png`, fullPage: true });
    }
    await tab.close();
  }
}

// mobile / tablet pass
const seenMobile = new Set(mobile.map((m) => `${m.url}|${m.width}`));
for (const [lang, prefix] of LANGS) {
  for (const page of ['', 'partnerships/']) {
    for (const width of [360, 390]) {
      const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
      if (seenMobile.has(`${url}|${width}`)) continue;
      const tab = await browser.newPage({ viewport: { width, height: 900 }, isMobile: width < 700, hasTouch: width < 700 });
      try {
        await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await tab.waitForTimeout(250);
        const m = await tab.evaluate(measure);
        mobile.push({ url, width, overflow: m.overflow, headerHeight: m.headerHeight, broken: m.broken });
      } catch (e) {
        mobile.push({ url, width, error: String(e).slice(0, 80) });
      }
      saveCkpt();
      await tab.close();
    }
  }
}

const shot = async (tab, name) => {
  await tab.screenshot({ path: `${OUT}/${name}.png` });
};

// 768 tablet sanity (one language pair is enough — layout is identical)
for (const [lang, prefix] of [['en', ''], ['zh', '/zh']]) {
  for (const page of ['', 'partnerships/']) {
    const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
    const tab = await browser.newPage({ viewport: { width: 768, height: 900 } });
    try {
      await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await tab.waitForTimeout(250);
      const m = await tab.evaluate(measure);
      mobile.push({ url, width: 768, overflow: m.overflow, headerHeight: m.headerHeight, broken: m.broken });
    } catch (e) {
      mobile.push({ url, width: 768, error: String(e).slice(0, 80) });
    }
    await tab.close();
  }
}

// home fold + module shots on live
try {
  const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await tab.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await tab.evaluate(() => document.querySelectorAll('[data-v14-reveal]').forEach((n) => n.classList.add('is-revealed')));
  await tab.evaluate(() => [...document.images].forEach((i) => { i.loading = 'eager'; }));
  await tab.waitForTimeout(900);
  await shot(tab, 'en-home-fold');
  for (const [sel, name] of [['.v14-motion', 'en-home-motion'], ['.v14-pulse-inner', 'en-home-pulse'], ['.v14-voice-grid', 'en-home-voices']]) {
    const el = tab.locator(sel).first();
    if (await el.count()) {
      await el.scrollIntoViewIfNeeded();
      await tab.waitForTimeout(350);
      await shot(tab, name);
    }
  }
  await tab.close();
} catch (e) {
  errors.push({ phase: 'home shots', error: String(e).slice(0, 140) });
}

// mobile full page
try {
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await tab.goto(`${ORIGIN}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await tab.evaluate(() => document.querySelectorAll('[data-v14-reveal]').forEach((n) => n.classList.add('is-revealed')));
  await tab.evaluate(() => [...document.images].forEach((i) => { i.loading = 'eager'; }));
  await tab.waitForTimeout(900);
  await tab.screenshot({ path: `${OUT}/en-home-390-full.png`, fullPage: true });
  await tab.close();
} catch (e) {
  errors.push({ phase: 'mobile shot', error: String(e).slice(0, 140) });
}

await browser.close();

const homeRows = rows.filter((r) => r.page === 'home');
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
    tokens: [...new Set(rows.map((r) => r.navy))],
    homeModules: homeRows.filter((r) => r.v14).map((r) => ({ lang: r.lang, ...r.v14 })),
    revealNodes: [...new Set(rows.filter((r) => r.v14).map((r) => `${r.lang}/${r.page}:${r.v14.reveal}`))],
  },
  mobile: {
    checked: mobile.length,
    overflow: mobile.filter((m) => m.overflow > 0),
    broken: mobile.filter((m) => m.broken > 0),
    header360: [...new Set(mobile.filter((m) => m.width === 360).map((m) => m.headerHeight))],
    header390: [...new Set(mobile.filter((m) => m.width === 390).map((m) => m.headerHeight))],
    header768: [...new Set(mobile.filter((m) => m.width === 768).map((m) => m.headerHeight))],
    errors: mobile.filter((m) => m.error),
  },
  rows,
  errors,
};
writeFileSync('temp/v14_live.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify({ summary: report.summary, mobile: report.mobile, errors }, null, 1));
