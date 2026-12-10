// V18.4 live acceptance: 40 routes, domains, rosters, stories, five languages, polish evidence, contact.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.V184_SITE || 'https://www.singaporeyouth.com';
const OUT = process.env.V184_OUT || 'output/v184-live';
fs.mkdirSync(OUT, { recursive: true });
const PAGES = ['/', '/about/', '/network/', '/people/', '/impact/', '/ai/', '/partnerships/', '/contact/'];
const LANGS = ['', '/zh', '/fr', '/de', '/ru'];

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const out = { routes: [], langs: [], roster: {}, stories: {}, polish: {}, contact: {}, domains: {}, errors: [] };

// 1. 40 routes
for (const l of LANGS) {
  for (const p of PAGES) {
    const url = BASE + l + p;
    const res = await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(180);
    out.routes.push({
      url: url.replace(BASE, '') || '/',
      status: res ? res.status() : 0,
      h1: await page.evaluate(() => document.querySelector('h1')?.textContent?.trim() || ''),
      broken: await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).length),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    });
  }
}

// 2. domains
for (const host of ['https://www.singaporeyouth.com', 'https://singaporeyouth.com']) {
  const res = await page.goto(host + '/partnerships/', { waitUntil: 'load' });
  out.domains[host] = {
    status: res ? res.status() : 0,
    finalUrl: page.url(),
    agenda: await page.evaluate(() => document.querySelectorAll('.syc-agenda').length),
    title: await page.title(),
  };
}

// 3. country teams roster (all pages of the directory)
await page.goto(BASE + '/people/', { waitUntil: 'load' });
await page.waitForTimeout(600);
const roster = await page.evaluate(async () => {
  const collect = () => [...document.querySelectorAll('.team-country')].map((s) => ({
    country: s.querySelector('h3, h2, .team-country-name')?.textContent?.trim() || '',
    members: [...s.querySelectorAll('.member-line')].map((m) => m.textContent.replace(/\s+/g, ' ').trim()),
  }));
  let all = collect();
  const next = [...document.querySelectorAll('button')].find((b) => /next/i.test(b.textContent) || /next/i.test(b.getAttribute('aria-label') || ''));
  let guard = 0;
  while (next && !next.disabled && guard < 12) {
    next.click();
    await new Promise((r) => setTimeout(r, 350));
    all = all.concat(collect());
    guard += 1;
  }
  return all;
});
const seen = new Map();
for (const g of roster) if (g.country && !seen.has(g.country)) seen.set(g.country, g.members);
out.roster = {
  countries: seen.size,
  groups_rendered: roster.length,
  members_total: [...seen.values()].reduce((a, m) => a + m.length, 0),
  sample: [...seen.entries()].slice(0, 3).map(([c, m]) => ({ country: c, members: m.length, first: m[0] })),
};

// 4. stories / real collaborations preserved
await page.goto(BASE + '/impact/', { waitUntil: 'load' });
await page.waitForTimeout(500);
out.stories = await page.evaluate(() => ({
  cards: [...document.querySelectorAll('.story-card')].map((c) => ({
    title: c.querySelector('h3, h2')?.textContent?.trim(),
    href: c.getAttribute('href') || c.querySelector('a')?.getAttribute('href'),
  })),
}));
for (const s of ['qiandao', 'joint-ai']) {
  await page.goto(`${BASE}/impact/?story=${s}`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  out.stories[s] = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim(),
    mentionsQiandao: document.body.innerText.includes('Qiandao'),
    mentionsZhejiang: document.body.innerText.includes('Zhejiang'),
    paragraphs: document.querySelectorAll('main p').length,
  }));
}

// 5. five-language titles per page
for (const l of LANGS) {
  for (const p of PAGES) {
    await page.goto(BASE + l + p, { waitUntil: 'load' });
    await page.waitForTimeout(150);
    out.langs.push({ lang: l || '/en', page: p, title: (await page.title()).slice(0, 70), htmlLang: await page.evaluate(() => document.documentElement.lang) });
  }
}

// 6. site polish evidence
await page.goto(BASE + '/', { waitUntil: 'load' });
await page.waitForTimeout(500);
const headerBefore = await page.evaluate(() => {
  const h = document.querySelector('.header');
  return h ? { boxShadow: getComputedStyle(h).boxShadow, scrollState: h.dataset.scrolled || '', transition: getComputedStyle(document.querySelector('.nav-item > a')).transition } : null;
});
await page.evaluate(() => window.scrollTo(0, 900));
await page.waitForTimeout(600);
const headerAfter = await page.evaluate(() => {
  const h = document.querySelector('.header');
  return { boxShadow: getComputedStyle(h).boxShadow, scrollState: h.dataset.scrolled || '', borderBottom: getComputedStyle(h).borderBottomColor };
});
await page.screenshot({ path: `${OUT}/polish-header-scrolled.png` });
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(400);
await page.goto(BASE + '/impact/', { waitUntil: 'load' });
await page.waitForTimeout(700);
const card = page.locator('.story-card').first();
let hoverStyle = null;
if (await card.count()) {
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const idle = await card.evaluate((el) => ({
    transform: getComputedStyle(el).transform,
    shadow: getComputedStyle(el).boxShadow,
    imgTransform: getComputedStyle(el.querySelector('img') || el).transform,
  }));
  await card.hover();
  await page.waitForTimeout(600);
  const hov = await card.evaluate((el) => ({
    transform: getComputedStyle(el).transform,
    shadow: getComputedStyle(el).boxShadow,
    imgTransform: getComputedStyle(el.querySelector('img') || el).transform,
  }));
  hoverStyle = { idle, hover: hov, changed: JSON.stringify(idle) !== JSON.stringify(hov) };
  await page.screenshot({ path: `${OUT}/polish-card-hover.png` });
}
out.polish = { dataAttr: await page.evaluate(() => document.documentElement.dataset.sycPolish || ''), headerBefore, headerAfter, hoverStyle };

// 7. contact form
await page.goto(`${BASE}/contact/?topic=partnership&country=DE&area=digital`, { waitUntil: 'load' });
await page.waitForTimeout(500);
out.contact.prefill = await page.evaluate(() => ({
  topic: document.getElementById('topic')?.value,
  recipient: document.getElementById('recipient')?.textContent?.trim(),
  subject: document.getElementById('subject')?.value,
  emails: [...document.querySelectorAll('[data-email]')].map((e) => e.dataset.email),
  copyDraft: !!document.getElementById('copyDraft'),
  requiredFields: [...document.querySelectorAll('#enquiry [required]')].map((f) => f.id),
}));
await page.selectOption('#topic', 'general');
await page.waitForTimeout(300);
out.contact.general = await page.evaluate(() => ({
  recipient: document.getElementById('recipient')?.textContent?.trim(),
  subject: document.getElementById('subject')?.value,
}));
await page.screenshot({ path: `${OUT}/contact-live-1440.png`, fullPage: true });

out.errors = errors.slice(0, 20);
fs.writeFileSync(`${OUT}/accept.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({
  route_fail: out.routes.filter((r) => r.status !== 200 || r.broken > 0 || r.overflow > 0),
  route_count: out.routes.length,
  domains: out.domains,
  roster: out.roster,
  stories: out.stories,
  polish: out.polish,
  contact: out.contact,
  errors: out.errors,
}, null, 1));
await browser.close();
