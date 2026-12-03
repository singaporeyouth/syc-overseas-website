import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://localhost:4399';
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const report = {};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();

// ---------- 1. Navigation ----------
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForTimeout(400);
report.nav = await page.evaluate(() => {
  const nav = document.querySelector('#primarynav');
  const top = [...nav.querySelectorAll('.navitem > a')].map((a) => a.textContent.trim());
  const subs = [...nav.querySelectorAll('.navitem.has-sub')].map((n) => ({
    parent: n.querySelector('a').textContent.trim(),
    children: [...n.querySelectorAll('.navsub a')].map((a) => a.textContent.trim()),
  }));
  return { top, topCount: top.length, subs, cta: document.querySelector('.navcta')?.textContent.trim() };
});

// submenu opens on hover, and stays keyboard reachable
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.hover('.navitem.has-sub >> nth=0');
await page.waitForTimeout(250);
report.navHover = await page.evaluate(() => {
  const panel = document.querySelector('.navitem.has-sub .navsub');
  const cs = getComputedStyle(panel);
  const r = panel.getBoundingClientRect();
  return { visibility: cs.visibility, opacity: cs.opacity, width: Math.round(r.width), height: Math.round(r.height) };
});

// active state inheritance: on /people/ the Network parent should be marked active
await page.goto(BASE + '/people/', { waitUntil: 'load' });
report.navActiveOnTeams = await page.evaluate(() =>
  [...document.querySelectorAll('#primarynav .navitem')].map((n) => ({
    label: n.querySelector('a').textContent.trim(),
    active: n.classList.contains('active') || n.querySelector('a').classList.contains('active'),
  })),
);

// ---------- 2. Country Teams ----------
await page.goto(BASE + '/people/', { waitUntil: 'load' });
await page.waitForTimeout(400);
report.teams = await page.evaluate(() => {
  const grid = document.querySelector('#teamgrid');
  const cards = [...grid.querySelectorAll('.v9-country')];
  const memberRows = grid.querySelectorAll('.member');
  const withMembers = cards.filter((c) => c.querySelectorAll('.member').length > 0);
  const pending = cards.filter((c) => c.querySelectorAll('.member').length === 0);
  return {
    totalCountries: cards.length,
    countriesWithMembers: withMembers.length,
    countriesPending: pending.length,
    pendingCodes: pending.map((c) => c.dataset.iso),
    memberRows: memberRows.length,
    perCountry: [...new Set(cards.map((c) => c.querySelectorAll('.member').length))],
    avatarImgs: grid.querySelectorAll('img').length,
    visibleOnFirstPage: cards.filter((c) => c.offsetParent !== null).length,
    banner: document.querySelector('.v11-preview-banner')?.textContent.replace(/\s+/g, ' ').trim(),
    resultbar: document.querySelector('#teamcount')?.textContent.replace(/\s+/g, ' ').trim(),
    sampleBadges: grid.querySelectorAll('.v11-badge').length,
    hasRole: !!grid.querySelector('.member small'),
    firstCard: (() => {
      const c = cards[0];
      return c && {
        iso: c.dataset.iso,
        members: [...c.querySelectorAll('.member')].map((m) => m.textContent.replace(/\s+/g, ' ').trim()),
      };
    })(),
  };
});

// pagination: next page should swap cards
report.teamsPagination = await page.evaluate(async () => {
  const before = [...document.querySelectorAll('#teamgrid .v9-country')].filter((c) => c.offsetParent !== null).length;
  const next = document.querySelector('[data-page-next], .v9-pagination [data-page="next"], .pager button:last-child');
  return { visibleBefore: before, nextButtonFound: Boolean(next) };
});
const nextBtn = page.locator('#netpages, .v9-pagination, .pager').first();
report.teamsPagerText = await page.evaluate(() => {
  const p = document.querySelector('.v9-pagination, .pager, #teampages');
  return p ? p.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : null;
});

// search by member name
await page.fill('#teamsearch', 'Aarav');
await page.waitForTimeout(350);
report.teamsSearchByName = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('#teamgrid .v9-country')].filter((c) => c.offsetParent !== null);
  return { visible: cards.length, iso: cards.map((c) => c.dataset.iso), resultbar: document.querySelector('#teamcount')?.textContent.replace(/\s+/g, ' ').trim() };
});
await page.fill('#teamsearch', '');
await page.waitForTimeout(300);

// ---------- 3. Global Network layout ----------
await page.goto(BASE + '/network/', { waitUntil: 'load' });
await page.waitForTimeout(500);
report.network = await page.evaluate(() => {
  const ov = document.querySelector('.v9-map-overview');
  const field = document.querySelector('.v9-mapfield');
  const detail = document.querySelector('.v9-map-detail');
  const list = document.querySelector('#netlist');
  const cards = [...document.querySelectorAll('#netlist .v9-net-card')];
  const box = (el) => (el ? { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } : null);
  const dirTop = list ? Math.round(list.getBoundingClientRect().top) : null;
  const detailBottom = detail ? Math.round(detail.getBoundingClientRect().bottom) : null;
  const cols = list ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 0;
  return {
    overview: box(ov),
    map: box(field),
    detail: box(detail),
    heightDelta: field && detail ? Math.abs(field.getBoundingClientRect().height - detail.getBoundingClientRect().height) : null,
    directoryWidth: box(list),
    directoryColumns: cols,
    directoryStartsBelowDetail: dirTop !== null && detailBottom !== null ? dirTop >= detailBottom - 4 : null,
    visibleCountryCards: cards.filter((c) => c.offsetParent !== null).length,
    totalDirectoryCards: cards.length,
    detailSticky: detail ? getComputedStyle(detail).position : null,
  };
});
// switching country from the directory updates the right-hand detail
await page.click('#netlist .v9-net-card >> nth=3');
await page.waitForTimeout(350);
report.networkDetailSwap = await page.evaluate(() => document.querySelector('.v9-map-detail')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 120));
// pins present
report.networkPins = await page.evaluate(() => document.querySelectorAll('.v9-pin, .v9-mapfield [data-pin]').length);

// ---------- 4. Overflow across widths ----------
const WIDTHS = [1920, 1440, 1280, 1024, 768, 390];
const PATHS = ['/', '/about/', '/network/', '/people/', '/impact/', '/partnerships/', '/ai/', '/contact/'];
report.overflow = [];
for (const w of WIDTHS) {
  const c = await browser.newContext({ viewport: { width: w, height: 900 } });
  const p = await c.newPage();
  for (const langPrefix of ['', '/zh']) {
    for (const path of PATHS) {
      await p.goto(BASE + langPrefix + path, { waitUntil: 'load' });
      await p.waitForTimeout(120);
      const over = await p.evaluate(() => {
        const de = document.documentElement;
        const offenders = [...document.querySelectorAll('body *')]
          .filter((el) => el.getBoundingClientRect().right > de.clientWidth + 1)
          .slice(0, 3)
          .map((el) => el.className || el.tagName);
        return { scrollW: de.scrollWidth, clientW: de.clientWidth, offenders };
      });
      if (over.scrollW > over.clientW + 1) {
        report.overflow.push({ width: w, lang: langPrefix || 'en', path, ...over });
      }
    }
  }
  await c.close();
}

// ---------- 5. Mobile navigation + teams ----------
const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mp = await m.newPage();
await mp.goto(BASE + '/people/', { waitUntil: 'load' });
await mp.waitForTimeout(300);
await mp.click('#menutoggle');
await mp.waitForTimeout(300);
report.mobileNav = await mp.evaluate(() => {
  const nav = document.querySelector('#primarynav');
  return {
    open: nav.classList.contains('open'),
    items: nav.querySelectorAll('.navitem > a').length,
    subLinks: [...nav.querySelectorAll('.navsub a')].map((a) => ({ t: a.textContent.trim(), visible: a.offsetParent !== null })),
  };
});
await mp.click('#menutoggle');
await mp.waitForTimeout(250);
report.mobileTeams = await mp.evaluate(() => {
  const grid = document.querySelector('#teamgrid');
  const cards = [...grid.querySelectorAll('.v9-country')].filter((c) => c.offsetParent !== null);
  const first = cards[0];
  return {
    visibleCountries: cards.length,
    firstCardWidth: first ? Math.round(first.getBoundingClientRect().width) : null,
    memberText: first ? first.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : null,
    viewport: window.innerWidth,
  };
});
await m.close();

await ctx.close();
await browser.close();
fs.writeFileSync('temp_v11_qa.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
