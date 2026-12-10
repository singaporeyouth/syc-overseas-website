// V18.5 targeted checks. Usage: node scripts/v185_targeted.mjs [baseUrl] [outJson]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const BASE = process.argv[2] || 'https://www.singaporeyouth.com';
const OUT = process.argv[3] || 'output/v185-live/targeted.json';
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
const R = {};
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(300); };

// story details
R.stories = {};
for (const id of ['qiandao', 'brussels', 'opportunities', 'joint-ai', 'doha-agenda']) {
  await go('/impact/?story=' + id);
  R.stories[id] = await page.evaluate(() => ({
    h1: document.querySelector('.story-article h1')?.innerText.trim(),
    kicker: document.querySelector('.story-article .kicker')?.innerText.trim(),
    links: [...document.querySelectorAll('.story-article a')].map((a) => [a.innerText.trim().slice(0, 32), a.getAttribute('href'), a.getAttribute('target')]),
    bodyLen: document.querySelector('.story-article .article-body')?.innerText.length,
    hash: location.search,
  }));
}
// check that story external links resolve
const ext = new Set();
for (const s of Object.values(R.stories)) for (const [, href] of s.links) if (href && /^https?:/.test(href)) ext.add(href);
R.storyLinkStatus = {};
for (const u of ext) { try { const r = await ctx.request.get(u, { timeout: 20000, maxRedirects: 5 }); R.storyLinkStatus[u] = r.status(); } catch (e) { R.storyLinkStatus[u] = String(e).slice(0, 50); } }

// mobile nav
await page.setViewportSize({ width: 390, height: 844 });
await go('/network/');
R.mobile = await page.evaluate(() => ({ toggle: !!document.getElementById('mobileToggle'), hidden: document.getElementById('mobileNav')?.hidden }));
await page.locator('#mobileToggle').click(); await page.waitForTimeout(250);
R.mobile.open = await page.evaluate(() => ({ hidden: document.getElementById('mobileNav')?.hidden, expanded: document.getElementById('mobileToggle')?.getAttribute('aria-expanded'), links: document.querySelectorAll('#mobileNav a').length, height: document.querySelector('#mobileNav')?.getBoundingClientRect().height }));
await page.locator('#mobileToggle').click(); await page.waitForTimeout(200);
R.mobile.closed = await page.evaluate(() => document.getElementById('mobileNav')?.hidden);

// network map pins
await page.setViewportSize({ width: 1440, height: 900 });
await go('/network/');
R.map = await page.evaluate(() => ({ pins: document.querySelectorAll('[data-pin]').length, select: document.getElementById('mapSelect')?.options.length }));
let deClickOk = true; try { await page.locator('[data-pin="DE"]').click({ timeout: 4000 }); } catch (e) { deClickOk = false; await page.locator('[data-pin="DE"]').click({ force: true }); }
R.map.deNormalClickable = deClickOk;
await page.waitForTimeout(300);
R.map.afterDE = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 50), sel: document.getElementById('mapSelect')?.value, active: document.querySelector('[data-pin].active')?.dataset.pin, url: location.search }));
await page.locator('#mapSelect').selectOption('JP'); await page.waitForTimeout(300);
R.map.afterSelectJP = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 50), active: document.querySelector('[data-pin].active')?.dataset.pin }));
await page.locator('#region').selectOption('africa'); await page.waitForTimeout(300);
R.map.afterAfrica = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 50), active: document.querySelector('[data-pin].active')?.dataset.pin, pinsVisible: [...document.querySelectorAll('[data-pin]')].filter((b) => b.offsetParent !== null).length, count: document.getElementById('resultCount')?.innerText.trim() }));

// teams totals across pages
await go('/people/');
let totals = { members: 0, countries: 0, pages: 0 };
for (let i = 0; i < 6; i++) {
  const d = await page.evaluate(() => ({ m: document.querySelectorAll('.member-line').length, c: document.querySelectorAll('.team-country').length, next: !!document.querySelector('.pager button:last-child:not([disabled]), .pagination button:last-child:not([disabled])') }));
  totals.members += d.m; totals.countries += d.c; totals.pages += 1;
  const next = page.locator('.pager button, .pagination button').last();
  if (!(await next.count()) || await next.isDisabled()) break;
  await next.click(); await page.waitForTimeout(250);
}
R.teamsTotals = totals;

// home metrics + hero + roster
await go('/');
R.home = await page.evaluate(() => ({
  metrics: [...document.querySelectorAll('.metric, .metrics > *')].map((m) => m.innerText.replace(/\s+/g, ' ').trim().slice(0, 60)).slice(0, 6),
  heroSrcset: document.querySelector('.hero img')?.getAttribute('srcset'),
  heroSizes: document.querySelector('.hero img')?.getAttribute('sizes'),
  homeStories: [...document.querySelectorAll('.home-story')].map((a) => a.getAttribute('href')),
  eco: [...document.querySelectorAll('.eco-app')].map((a) => [a.innerText.replace(/\s+/g, ' ').trim().slice(0, 30), a.getAttribute('href')]),
}));

// footer ecosystem + legal
R.footer = await page.evaluate(() => ({ links: [...document.querySelectorAll('footer a')].map((a) => [a.innerText.replace(/\s+/g, ' ').trim().slice(0, 28), a.getAttribute('href')]), headings: [...document.querySelectorAll('footer h3')].map((h) => h.innerText.trim()) }));

// agenda country interaction
await go('/partnerships/');
R.agenda = await page.evaluate(() => ({ cta: document.querySelector('#syc-collaboration-agenda a[href*="contact"]')?.getAttribute('href'), countrySel: !!document.querySelector('#syc-collaboration-agenda select'), areaButtons: document.querySelectorAll('#syc-collaboration-agenda [data-area]').length }));
await page.locator('#syc-collaboration-agenda [data-area="digital"]').click(); await page.waitForTimeout(250);
R.agenda.afterArea = await page.evaluate(() => ({ cta: document.querySelector('#syc-collaboration-agenda a[href*="contact"]')?.getAttribute('href'), pressed: [...document.querySelectorAll('#syc-collaboration-agenda [data-area][aria-pressed="true"]')].map((b) => b.dataset.area) }));
await page.locator('#syc-collaboration-agenda [data-region="europe"]').click(); await page.waitForTimeout(300);
R.agenda.afterRegion = await page.evaluate(() => ({ cta: document.querySelector('#syc-collaboration-agenda a[href*="contact"]')?.getAttribute('href'), options: [...(document.querySelector('#syc-collaboration-agenda select[data-country-select]')?.options || [])].map((o) => o.value).slice(0, 14) }));
const cnt = page.locator('#syc-collaboration-agenda select[data-country-select]');
if (await cnt.count()) { await cnt.selectOption('DE').catch(() => cnt.selectOption({ index: 1 })); await page.waitForTimeout(300); }
R.agenda.afterCountry = await page.evaluate(() => ({ cta: document.querySelector('#syc-collaboration-agenda a[href*="contact"]')?.getAttribute('href') }));
R.agenda.keyboard = await page.evaluate(() => { const b = document.querySelector('#syc-collaboration-agenda [data-region="europe"]'); b.focus(); return document.activeElement === b; });

// 5 locale SEO titles for contact/impact
R.seoTitles = {};
for (const lg of ['', '/zh', '/fr', '/de', '/ru']) { await go(lg + '/contact/'); R.seoTitles[lg || 'en'] = await page.title(); }

R.errors = errs;
fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await browser.close();
