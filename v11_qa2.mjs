import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://localhost:4399';
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const out = {};
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();

// ---------- internal links ----------
const PAGES = ['/', '/about/', '/network/', '/people/', '/impact/', '/partnerships/', '/ai/', '/contact/',
  '/zh/', '/zh/about/', '/zh/network/', '/zh/people/', '/zh/impact/', '/zh/partnerships/', '/zh/ai/', '/zh/contact/'];
const internal = new Set();
const external = new Set();
const statuses = {};
for (const p of PAGES) {
  const res = await page.goto(BASE + p, { waitUntil: 'load' });
  statuses[p] = res.status();
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
  for (const h of links) {
    if (!h) continue;
    if (h.startsWith('http')) external.add(h.split('#')[0]);
    else if (h.startsWith('/')) internal.add(h.split('#')[0]);
    else if (h.startsWith('#')) continue;
    else internal.add(h.split('#')[0]);
  }
}
out.pageStatuses = statuses;
const brokenInternal = [];
for (const h of internal) {
  const res = await page.request.get(BASE + h, { maxRedirects: 0 });
  if (res.status() >= 400) brokenInternal.push({ href: h, status: res.status() });
}
out.internalChecked = internal.size;
out.brokenInternal = brokenInternal;
out.external = [...external];
const brokenExternal = [];
for (const h of external) {
  try {
    const res = await page.request.get(h, { timeout: 20000, maxRedirects: 5 });
    if (res.status() >= 400) brokenExternal.push({ href: h, status: res.status() });
  } catch (e) {
    brokenExternal.push({ href: h, error: String(e).slice(0, 80) });
  }
}
out.brokenExternal = brokenExternal;

// ---------- legacy locales ----------
for (const loc of ['ja', 'ko', 'fr', 'ru']) {
  await page.goto(`${BASE}/${loc}/network/`, { waitUntil: 'load' });
  await page.waitForTimeout(1600);
  out[`legacy_${loc}`] = { finalUrl: page.url().replace(BASE, ''), hasNotice: await page.evaluate(() => !!document.querySelector('.locale-notice, [data-locale-notice], .v10-locale-notice')) };
}

// ---------- zh core checks ----------
await page.goto(BASE + '/zh/people/', { waitUntil: 'load' });
await page.waitForTimeout(300);
out.zhTeams = await page.evaluate(() => ({
  banner: document.querySelector('.v11-preview-banner')?.textContent.replace(/\s+/g, ' ').trim(),
  firstCard: document.querySelector('#teamgrid .v9-country')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 100),
  nav: [...document.querySelectorAll('#primarynav .navitem > a')].map((a) => a.textContent.trim()),
}));
await page.goto(BASE + '/zh/', { waitUntil: 'load' });
out.zhHome = await page.evaluate(() => ({
  sections: [...document.querySelectorAll('main section')].map((s) => s.id),
  imgs: document.querySelectorAll('main img').length,
}));

// ---------- screenshot set (after) ----------
const OUT = 'screenshots/v11-after';
fs.mkdirSync(OUT, { recursive: true });
const SHOTS = [['home', '/'], ['network', '/network/'], ['teams', '/people/'], ['work', '/impact/'], ['about', '/about/'], ['partnerships', '/partnerships/'], ['ai', '/ai/'], ['contact', '/contact/']];
for (const [name, path] of SHOTS) {
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/en-${name}-1440.png`, fullPage: true });
}
await page.goto(BASE + '/zh/', { waitUntil: 'load' });
await page.waitForTimeout(400);
for (const [name, path] of [['home', '/zh/'], ['teams', '/zh/people/'], ['network', '/zh/network/'], ['work', '/zh/impact/']]) {
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/zh-${name}-1440.png`, fullPage: true });
}

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mp = await mobile.newPage();
for (const [name, path] of [['home', '/'], ['network', '/network/'], ['teams', '/people/'], ['work', '/impact/']]) {
  await mp.goto(BASE + path, { waitUntil: 'load' });
  await mp.waitForTimeout(500);
  await mp.screenshot({ path: `${OUT}/mobile-${name}-390.png`, fullPage: true });
}
await mobile.close();

const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 } });
const tp = await tablet.newPage();
for (const [name, path] of [['home', '/'], ['network', '/network/'], ['teams', '/people/']]) {
  await tp.goto(BASE + path, { waitUntil: 'load' });
  await tp.waitForTimeout(400);
  await tp.screenshot({ path: `${OUT}/tablet-${name}-768.png`, fullPage: true });
}
await tablet.close();

// component close-ups
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForTimeout(400);
await page.locator('#home-hero').screenshot({ path: `${OUT}/component-hero.png` });
await page.locator('#home-logos').screenshot({ path: `${OUT}/component-logos.png` });
await page.locator('#participation-pathways').screenshot({ path: `${OUT}/component-pathways.png` });
await page.locator('#home-action').screenshot({ path: `${OUT}/component-cases.png` });
await page.goto(BASE + '/network/', { waitUntil: 'load' });
await page.waitForTimeout(400);
await page.locator('#network-explorer').screenshot({ path: `${OUT}/component-network.png` });
await page.goto(BASE + '/people/', { waitUntil: 'load' });
await page.waitForTimeout(400);
await page.locator('#teams-directory').screenshot({ path: `${OUT}/component-teams.png` });

await ctx.close();
await browser.close();
fs.writeFileSync('temp_v11_qa2.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 4000));
