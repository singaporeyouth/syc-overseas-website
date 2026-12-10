// V18.5 interaction regression audit. Usage: node scripts/v185_interact.mjs [baseUrl] [outJson]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const BASE = process.argv[2] || 'https://www.singaporeyouth.com';
const OUT = process.argv[3] || 'output/v185-live/interact.json';
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
const R = {};
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'load' }); await page.waitForTimeout(350); };

// ---------- NETWORK ----------
await go('/network/');
R.network = await page.evaluate(() => ({
  points: document.querySelectorAll('[data-iso], .map-point').length,
  pointsAria: [...document.querySelectorAll('[data-iso]')].slice(0, 3).map((b) => [b.getAttribute('data-iso'), b.getAttribute('aria-label')]),
  detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 60),
  count: document.getElementById('resultCount')?.innerText.trim(),
}));
// click Germany point
const dePoint = page.locator('[data-iso="DE"]');
R.network.hasDePoint = await dePoint.count();
if (await dePoint.count()) { await dePoint.first().click(); await page.waitForTimeout(300); }
R.network.afterClickDE = await page.evaluate(() => document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 70));
// select region without DE (africa)
await page.locator('#region').selectOption('africa'); await page.waitForTimeout(350);
R.network.afterAfrica = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 70), count: document.getElementById('resultCount')?.innerText.trim(), visiblePoints: [...document.querySelectorAll('[data-iso]')].filter((b) => b.offsetParent !== null).length }));
await page.locator('#clear').click(); await page.waitForTimeout(350);
R.network.afterClear = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 70), count: document.getElementById('resultCount')?.innerText.trim() }));
// keyboard
await page.locator('#region').focus(); await page.keyboard.press('Escape');
R.network.countriesInHero = await page.evaluate(() => (document.body.innerText.match(/\d+ countries[^.\n]{0,40}/gi) || []).slice(0, 4));

// ---------- TEAMS ----------
await go('/people/');
R.teams = await page.evaluate(() => ({ pager: [...document.querySelectorAll('.pager button, .pagination button, [data-page]')].map((b) => b.innerText.trim()).slice(0, 12), count: document.getElementById('resultCount')?.innerText.trim(), cards: document.querySelectorAll('.team-country').length }));
const nextBtn = page.locator('.pager button, .pagination button, [data-page]').last();
if (await nextBtn.count()) { await nextBtn.click(); await page.waitForTimeout(350); }
R.teams.page2 = await page.evaluate(() => ({ cards: document.querySelectorAll('.team-country').length, first: document.querySelector('.team-country h3')?.innerText, count: document.getElementById('resultCount')?.innerText.trim() }));

// ---------- WORK ----------
await go('/impact/');
R.work = await page.evaluate(() => ({ cards: document.querySelectorAll('.story-card, article.story').length, platform: [...document.querySelectorAll('a[href*="youthuni"],a[href*="youthxuni"],a[href*="youthx.uno"],a[href*="youthaios"]')].map((a) => a.href) }));
await go('/impact/?story=qiandao');
R.workDeep = await page.evaluate(() => ({ open: !!document.querySelector('.story-detail, [data-story-detail], .story-open'), title: document.querySelector('.story-detail h2, .story-detail h1')?.innerText, links: [...document.querySelectorAll('.story-detail a, [data-story-detail] a')].map((a) => a.href).slice(0, 8), text: (document.querySelector('.story-detail, [data-story-detail]')?.innerText || '').replace(/\s+/g, ' ').slice(0, 200) }));
await go('/impact/?filter=platform');
R.workFilter = await page.evaluate(() => ({ cards: document.querySelectorAll('.story-card').length, active: document.querySelector('[data-story-filter].active')?.innerText.trim() }));

// ---------- PARTNERSHIPS ----------
await go('/partnerships/');
R.partners = await page.evaluate(() => {
  const sec = document.getElementById('syc-collaboration-agenda');
  return {
    regions: [...sec.querySelectorAll('[data-region], .sca-region, button')].slice(0, 12).map((b) => b.innerText.replace(/\s+/g, ' ').trim().slice(0, 28)),
    areas: [...sec.querySelectorAll('[data-area]')].map((b) => b.innerText.trim()).slice(0, 10),
    cta: [...sec.querySelectorAll('a')].map((a) => [a.innerText.trim().slice(0, 30), a.getAttribute('href')]).slice(0, 6),
    mapPoints: sec.querySelectorAll('.sca-map-point, [data-iso]').length,
  };
});
const areaBtn = page.locator('#syc-collaboration-agenda [data-area], #syc-collaboration-agenda .sca-area').nth(1);
if (await areaBtn.count()) { await areaBtn.click(); await page.waitForTimeout(300); }
R.partners.afterArea = await page.evaluate(() => ({ cta: [...document.querySelectorAll('#syc-collaboration-agenda a')].map((a) => a.getAttribute('href')).filter((h) => h && h.includes('contact')), active: document.querySelector('#syc-collaboration-agenda .active, #syc-collaboration-agenda [aria-pressed="true"]')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 40) }));

// ---------- AI ----------
await go('/ai/');
await page.locator('[data-topic]').nth(2).click(); await page.waitForTimeout(250);
R.ai = await page.evaluate(() => ({ active: document.querySelector('[data-topic].active')?.innerText.replace(/\s+/g, ' ').slice(0, 50), detail: document.getElementById('topicDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 80) }));
await page.locator('[data-topic]').nth(2).focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
R.ai.afterArrow = await page.evaluate(() => document.querySelector('[data-topic].active')?.innerText.replace(/\s+/g, ' ').slice(0, 50));

// ---------- CONTACT ----------
await go('/contact/');
await page.locator('.copy-email').first().click(); await page.waitForTimeout(250);
R.contact = await page.evaluate(async () => {
  let clip = ''; try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e.message.slice(0, 40); }
  return { status: document.getElementById('copyStatus')?.innerText.trim(), clip, buttons: document.querySelectorAll('.copy-email').length };
});
await page.fill('#person', 'QA'); await page.fill('#message', 'QA draft'); await page.fill('#email', 'qa@example.com');
await page.locator('#copyDraft').click(); await page.waitForTimeout(300);
R.contact.draft = await page.evaluate(async () => {
  let clip = ''; try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR'; }
  return { status: document.getElementById('copyStatus')?.innerText.trim(), clip: clip.slice(0, 160), hidden: document.getElementById('draftText')?.hidden };
});
// mobile menu + language switch
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(250);
R.mobile = await page.evaluate(() => ({ burger: !!document.querySelector('#menuToggle, .nav-toggle, [aria-controls="nav"]'), navShown: getComputedStyle(document.querySelector('nav')).display }));
const burger = page.locator('#menuToggle, .nav-toggle, [aria-controls="nav"]');
if (await burger.count()) { await burger.first().click(); await page.waitForTimeout(300); R.mobile.afterOpen = await page.evaluate(() => ({ navVisible: document.querySelector('nav')?.getBoundingClientRect().height > 50, expanded: document.querySelector('[aria-expanded]')?.getAttribute('aria-expanded') })); }
R.footer = await page.evaluate(() => [...document.querySelectorAll('footer a')].map((a) => [a.innerText.trim().slice(0, 24), a.getAttribute('href')]).slice(0, 30));
await page.setViewportSize({ width: 1440, height: 900 });

// ---------- SEO / hreflang ----------
await go('/fr/contact/');
R.seo = await page.evaluate(() => ({
  title: document.title,
  canonical: document.querySelector('link[rel="canonical"]')?.href,
  hreflang: [...document.querySelectorAll('link[hreflang]')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]),
  desc: document.querySelector('meta[name="description"]')?.content?.slice(0, 70),
  og: [...document.querySelectorAll('meta[property^="og:"]')].map((m) => m.getAttribute('property')),
}));

R.errors = errs;
fs.writeFileSync(OUT, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await browser.close();
