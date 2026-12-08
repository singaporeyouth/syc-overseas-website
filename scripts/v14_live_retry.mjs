/**
 * V14 live retry: the first live sweep hit goto timeouts on a handful of
 * navigations (CDN/network flakiness, not page errors). Re-check only the
 * missed mobile viewports and capture the live screenshots for the report.
 *   node scripts/v14_live_retry.mjs
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://www.singaporeyouth.com';
const OUT = 'screenshots/v14-live';
mkdirSync(OUT, { recursive: true });

const ckpt = JSON.parse(readFileSync('temp/v14_live_ckpt.json', 'utf8'));
const done = new Set(ckpt.mobile.map((m) => `${m.url}|${m.width}`));
const mobile = ckpt.mobile.filter((m) => !m.error);

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const targets = [];
for (const [prefix, url] of [
  ['', ORIGIN + '/'],
  ['/partnerships/', ORIGIN + '/partnerships/'],
  ['/about/', ORIGIN + '/about/'],
  ['/zh', ORIGIN + '/zh/'],
  ['/fr', ORIGIN + '/fr/'],
  ['/de', ORIGIN + '/de/'],
  ['/ru', ORIGIN + '/ru/'],
]) {
  for (const width of [360, 390]) targets.push({ url, width });
}

const measure = () => ({
  overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
  headerHeight: Math.round(document.querySelector('.header')?.getBoundingClientRect().height || 0),
  broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
});

for (const t of targets) {
  if (done.has(`${t.url}|${t.width}`)) continue;
  const tab = await browser.newPage({ viewport: { width: t.width, height: 900 }, isMobile: true, hasTouch: true });
  let ok = false;
  for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
    try {
      await tab.goto(t.url, { waitUntil: 'commit', timeout: 45000 });
      await tab.waitForSelector('.header', { timeout: 30000 });
      await tab.waitForTimeout(900);
      mobile.push({ url: t.url, width: t.width, ...(await tab.evaluate(measure)) });
      ok = true;
    } catch (e) {
      if (attempt === 2) mobile.push({ url: t.url, width: t.width, error: String(e).slice(0, 80) });
    }
  }
  await tab.close();
}

const shot = async (tab, name, fullPage = false) => tab.screenshot({ path: `${OUT}/${name}.png`, fullPage });

// live home screenshots (fold, modules, mobile full page)
{
  const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await tab.goto(`${ORIGIN}/`, { waitUntil: 'commit', timeout: 60000 });
  await tab.waitForSelector('.v14-motion', { timeout: 30000 });
  await tab.evaluate(() => document.querySelectorAll('[data-v14-reveal]').forEach((n) => n.classList.add('is-revealed')));
  await tab.evaluate(() => [...document.images].forEach((i) => { i.loading = 'eager'; }));
  await tab.waitForTimeout(1800);
  await shot(tab, 'en-home-fold');
  await shot(tab, 'en-home-1440-full', true);
  for (const [sel, name] of [['.v14-motion', 'en-home-motion'], ['.v14-pulse', 'en-home-pulse'], ['.v14-voices', 'en-home-voices']]) {
    const el = tab.locator(sel).first();
    if (await el.count()) {
      await el.scrollIntoViewIfNeeded();
      await tab.waitForTimeout(500);
      await shot(tab, name);
    }
  }
  await tab.close();
}

// about / partnerships / network evidence
for (const [path, tag] of [['/about/', 'about'], ['/partnerships/', 'partnerships'], ['/network/', 'network']]) {
  const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await tab.goto(ORIGIN + path, { waitUntil: 'commit', timeout: 60000 });
  await tab.waitForSelector('.header', { timeout: 30000 });
  await tab.evaluate(() => document.querySelectorAll('[data-v14-reveal]').forEach((n) => n.classList.add('is-revealed')));
  await tab.evaluate(() => [...document.images].forEach((i) => { i.loading = 'eager'; }));
  await tab.waitForTimeout(1600);
  await shot(tab, `en-${tag}-1440-full`, true);
  await tab.close();
}

{
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await tab.goto(`${ORIGIN}/`, { waitUntil: 'commit', timeout: 60000 });
  await tab.waitForSelector('.v14-motion', { timeout: 30000 });
  await tab.evaluate(() => document.querySelectorAll('[data-v14-reveal]').forEach((n) => n.classList.add('is-revealed')));
  await tab.evaluate(() => [...document.images].forEach((i) => { i.loading = 'eager'; }));
  await tab.waitForTimeout(1800);
  await shot(tab, 'en-home-390-full', true);
  await tab.close();
}

await browser.close();

const report = {
  checkedAt: new Date().toISOString(),
  mobile: {
    checked: mobile.length,
    overflow: mobile.filter((m) => m.overflow > 0),
    broken: mobile.filter((m) => m.broken > 0),
    header360: [...new Set(mobile.filter((m) => m.width === 360 && m.headerHeight).map((m) => m.headerHeight))],
    header390: [...new Set(mobile.filter((m) => m.width === 390 && m.headerHeight).map((m) => m.headerHeight))],
    header768: [...new Set(mobile.filter((m) => m.width === 768 && m.headerHeight).map((m) => m.headerHeight))],
    errors: mobile.filter((m) => m.error),
  },
};
writeFileSync('temp/v14_live_retry.json', JSON.stringify(report, null, 1));
writeFileSync('temp/v14_live_mobile_final.json', JSON.stringify(mobile, null, 1));
console.log(JSON.stringify(report, null, 1));
