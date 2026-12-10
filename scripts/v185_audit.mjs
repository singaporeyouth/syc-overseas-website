// V18.5 final QA audit. Usage: node scripts/v185_audit.mjs [baseUrl] [outJson]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.argv[2] || 'https://www.singaporeyouth.com';
const OUT = process.argv[3] || 'output/v185-live/audit.json';
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });

const LANGS = [['en', ''], ['zh', '/zh'], ['fr', '/fr'], ['de', '/de'], ['ru', '/ru']];
const PAGES = [['home', '/'], ['about', '/about/'], ['network', '/network/'], ['people', '/people/'], ['impact', '/impact/'], ['ai', '/ai/'], ['partnerships', '/partnerships/'], ['contact', '/contact/']];
const report = { base: BASE, at: new Date().toISOString(), routes: [], routeFail: [], lang: [], links: {}, assets: {}, sitemap: {}, seo: {}, content: {}, perf: {}, console: [] };
const push = (bucket, item) => { (report[bucket] = report[bucket] || []).push(item); };

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('requestfailed', (r) => errors.push('REQFAIL ' + r.url().slice(0, 160)));

// 1. 40 routes
for (const [lg, prefix] of LANGS) {
  for (const [key, route] of PAGES) {
    errors.length = 0;
    const url = BASE + prefix + route;
    let resp = null;
    try { resp = await page.goto(url, { waitUntil: 'load', timeout: 45000 }); } catch (e) { push('routeFail', { url, err: String(e).slice(0, 120) }); continue; }
    await page.waitForTimeout(180);
    const info = await page.evaluate(() => {
      const imgs = [...document.images];
      const links = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
      const hreflang = [...document.querySelectorAll('link[hreflang]')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]);
      const can = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
      const all = document.body.innerText;
      return {
        lang: document.documentElement.lang,
        title: document.title,
        h1: document.querySelector('h1')?.innerText.replace(/\s+/g, ' ').trim() || '',
        canonical: can,
        hreflang,
        broken: imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src')),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        footerEco: [...document.querySelectorAll('footer a[href^="http"]')].map((a) => a.href),
        text: all.replace(/\s+/g, ' ').slice(0, 4000),
        nr: links.length,
        version: [...document.querySelectorAll('script[src],link[rel="stylesheet"]')].map((n) => n.getAttribute('src') || n.getAttribute('href')).filter((s) => s && s.includes('/v18/')),
      };
    });
    report.routes.push({ url, status: resp?.status(), finalUrl: page.url(), key, lg, status2: info.status, lang: info.lang, title: info.title, h1: info.h1, broken: info.broken.length, overflow: info.overflow, errors: errors.slice(), eco: info.footerEco.length, ver: [...new Set(info.version.map((s) => (s.match(/\?v=(\d+)/) || [])[1]).filter(Boolean))] });
    if (lg === 'en') { report.seo[key] = { canonical: info.canonical, hreflang: info.hreflang }; report.links[key] = info.nr; }
    if (lg === 'en') report.content[key] = info.text;
    if (info.broken.length) push('assets', { url, broken: info.broken });
    if (errors.length) report.console.push({ url, errors: errors.slice() });
  }
}

// 2. Network + Teams + Contact + Home + Work + AI + Partnerships deep checks (en)
const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'load' }); await page.waitForTimeout(300); };

await go('/network/');
report.content.networkDetail = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const cnt = document.getElementById('resultCount')?.innerText.trim();
  const detail = document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 200);
  const cards = document.querySelectorAll('#directory .country-card, #directory article, #directory .team-country').length;
  return { resultCount: cnt, detail, cards, statsText: (document.body.innerText.match(/\d+\s*countries?[^.\n]{0,40}|\d+\s*regions?/gi) || []).slice(0, 8), mapHeight: q('.map-figure, .map-card, #mapView')?.clientHeight || 0 };
});
// region filter then clear → stale detail check
const regionSel = page.locator('#region');
await regionSel.selectOption('asia'); await page.waitForTimeout(250);
const asia = await page.evaluate(() => ({ cnt: document.getElementById('resultCount')?.innerText.trim(), cards: document.querySelectorAll('#directory .country-card, #directory article').length, detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 80) }));
await page.locator('#clear').click(); await page.waitForTimeout(250);
const cleared = await page.evaluate(() => ({ cnt: document.getElementById('resultCount')?.innerText.trim(), cards: document.querySelectorAll('#directory .country-card, #directory article').length, detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 80) }));
// unknown country
await go('/network/?country=ZZ');
const badCountry = await page.evaluate(() => ({ detail: document.getElementById('mapDetail')?.innerText.replace(/\s+/g, ' ').slice(0, 80), err: document.body.innerText.includes('undefined') }));
report.content.networkFilter = { asia, cleared, badCountry };

await go('/people/');
report.content.teams = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('.team-country')];
  const per = cards.map((c) => ({ iso: c.id.replace('team-', ''), members: c.querySelectorAll('.member-line').length, pending: !!c.querySelector('.roster-status') }));
  const body = document.body.innerText;
  return {
    cards: cards.length, totalMembers: per.reduce((a, b) => a + b.members, 0),
    min: Math.min(...per.map((p) => p.members)), empty: per.filter((p) => p.members === 0).map((p) => p.iso),
    pendingCount: per.filter((p) => p.pending).length,
    internalCount: (body.match(/0\s*\/\s*3–5|\/ 3–5|roster pending|待补充/gi) || []).slice(0, 5),
    count: document.getElementById('resultCount')?.innerText.trim(),
    nameMissing: (body.match(/(^|\n)\s*—\s*(\n|$)/g) || []).length,
  };
});
// search / region / pagination / deep country
const teamSearch = page.locator('#search');
await teamSearch.fill('Germany'); await page.waitForTimeout(300);
const tSearch = await page.evaluate(() => ({ cnt: document.getElementById('resultCount')?.innerText.trim(), cards: document.querySelectorAll('.team-country').length, h: document.querySelector('.team-country h3')?.innerText }));
await teamSearch.fill(''); await page.locator('#region').selectOption('europe'); await page.waitForTimeout(300);
const tRegion = await page.evaluate(() => ({ cnt: document.getElementById('resultCount')?.innerText.trim(), cards: document.querySelectorAll('.team-country').length }));
await page.locator('#region').selectOption(''); await page.waitForTimeout(200);
await go('/people/?country=DE');
const tDeep = await page.evaluate(() => ({ open: !!document.querySelector('.team-country.open, .team-country.expanded'), first: document.querySelector('.team-country h3')?.innerText, scrolled: window.scrollY }));
report.content.teamsFilter = { tSearch, tRegion, tDeep };

await go('/contact/?topic=partnership&country=DE&area=digital');
report.content.contact = await page.evaluate(() => {
  const mailto = [...document.querySelectorAll('a[href^="mailto:"]')].map((a) => a.getAttribute('href'));
  return {
    topic: document.getElementById('topic')?.value, recipient: document.getElementById('recipient')?.innerText.trim(),
    subject: document.getElementById('subject')?.value, copy: !!document.querySelector('[data-copy], #copySubject, .copy-subject'),
    mailto, successText: document.body.innerText.includes('sent successfully') || document.body.innerText.includes('已发送'),
    labels: [...document.querySelectorAll('label[for]')].map((l) => l.getAttribute('for')),
    legal: [...document.querySelectorAll('a')].filter((a) => /privacy|terms/i.test(a.getAttribute('href') || '')).map((a) => a.getAttribute('href')),
    faq: document.querySelectorAll('details, .faq-item').length,
  };
});
await page.selectOption('#topic', 'general'); await page.waitForTimeout(250);
report.content.contactGeneral = await page.evaluate(() => ({ recipient: document.getElementById('recipient')?.innerText.trim(), subject: document.getElementById('subject')?.value }));

await go('/');
report.content.home = await page.evaluate(() => {
  const img = document.querySelector('.hero img');
  const stories = [...document.querySelectorAll('.story-card a, .home-story a')].map((a) => a.getAttribute('href'));
  return {
    hero: img ? { src: img.getAttribute('src'), natural: [img.naturalWidth, img.naturalHeight], shown: [img.clientWidth, img.clientHeight], priority: img.getAttribute('fetchpriority'), loading: img.getAttribute('loading') } : null,
    readMore: stories.slice(0, 10), pause: !!document.getElementById('motion'),
    rosterRows: document.querySelectorAll('#homeRoster .roster-row, #homeRoster article, #homeRoster li').length,
    dupCountry: (document.body.innerText.match(/Singapore/g) || []).length,
  };
});

await go('/about/');
report.content.about = await page.evaluate(() => ({
  timeline: [...document.querySelectorAll('.timeline article')].map((a) => ({ time: a.querySelector('time')?.innerText.trim(), title: a.querySelector('h3')?.innerText.trim(), href: a.querySelector('a')?.getAttribute('href') })),
}));

await go('/impact/');
report.content.work = await page.evaluate(() => ({
  stories: document.querySelectorAll('.story-card').length,
  filters: [...document.querySelectorAll('[data-story-filter]')].map((b) => b.getAttribute('data-story-filter')),
  platformLinks: [...document.querySelectorAll('a[href*="youthuni"],a[href*="youthxuni"],a[href*="youthx.uno"],a[href*="youthaios"]')].map((a) => a.getAttribute('href')),
  sourceLinks: [...document.querySelectorAll('.story-card a[href^="http"]')].length,
}));

await go('/ai/');
report.content.ai = await page.evaluate(() => ({
  areas: document.querySelectorAll('[data-topic]').length,
  active: document.querySelector('[data-topic].active')?.innerText.replace(/\s+/g, ' ').slice(0, 60),
  detailH: document.getElementById('topicDetail')?.clientHeight,
}));

await go('/partnerships/');
report.content.partners = await page.evaluate(() => ({
  agenda: document.querySelectorAll('#syc-collaboration-agenda').length,
  regions: document.querySelectorAll('.sca-region, .sca-reg').length,
  points: document.querySelectorAll('.sca-map-point').length,
  cta: document.querySelector('.sca-cta, [data-agenda-cta]')?.getAttribute('href'),
  cn: document.body.innerText.includes('Qiandao') || document.body.innerText.includes('Zhongshu'),
}));

// 3. footer ecosystem + sitemap/robots
const fetchText = async (p) => { const r = await page.request.get(BASE + p); return { status: r.status(), body: (await r.text()).slice(0, 400000) }; };
const sm = await fetchText('/sitemap.xml');
const rb = await fetchText('/robots.txt');
report.sitemap = { status: sm.status, urls: (sm.body.match(/<loc>[^<]+<\/loc>/g) || []).length, hasZh: /\/zh\//.test(sm.body), jaKo: /\/ja\/|\/ko\//.test(sm.body), robotsStatus: rb.status, robots: rb.body.slice(0, 200) };

// 4. external platform reachability
report.external = {};
for (const u of ['https://www.youthuni.com/', 'https://www.youthxuni.com/', 'https://www.youthx.uno/', 'https://www.youthaios.xyz/']) {
  try { const r = await page.request.get(u, { timeout: 25000, maxRedirects: 5 }); report.external[u] = { status: r.status(), finalUrl: r.url() }; }
  catch (e) { report.external[u] = { err: String(e).slice(0, 120) }; }
}

// 5. perf lab on home (desktop + mobile)
report.perf = {};
for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const p2 = await ctx.newPage();
  await p2.setViewportSize(vp);
  await p2.addInitScript(() => {
    window.__lcp = 0; window.__cls = 0; window.__inp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = Math.max(window.__lcp, e.startTime + (e.loadTime || 0)); }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__inp = Math.max(window.__inp, e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 40 }); } catch (e) {}
  });
  await p2.goto(BASE + '/', { waitUntil: 'load' });
  await p2.waitForTimeout(1200);
  const m = await p2.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: +window.__cls.toFixed(4), inp: Math.round(window.__inp), fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0), dcl: Math.round(performance.timing.domContentLoadedEventEnd - performance.timing.navigationStart), transfer: performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || 0), 0) }));
  report.perf[label] = m;
  await p2.close();
}

fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
const sum = {
  routes: report.routes.length,
  notOK: report.routes.filter((r) => r.status !== 200 || r.finalUrl.includes('/404')),
  brokenAny: report.routes.filter((r) => r.broken > 0).map((r) => r.url),
  overflowAny: report.routes.filter((r) => r.overflow > 0).map((r) => [r.url, r.overflow]),
  consoleErrors: report.console.length,
  seoNoCanonical: Object.entries(report.seo).filter(([, v]) => !v.canonical).map(([k]) => k),
  hreflangCounts: Object.fromEntries(Object.entries(report.seo).map(([k, v]) => [k, v.hreflang.length])),
  teams: report.content.teams, networkDetail: report.content.networkDetail, networkFilter: report.content.networkFilter,
  teamsFilter: report.content.teamsFilter, contact: report.content.contact, contactGeneral: report.content.contactGeneral,
  home: report.content.home, work: report.content.work, partners: report.content.partners, ai: report.content.ai,
  sitemap: report.sitemap, external: report.external, perf: report.perf,
};
console.log(JSON.stringify(sum, null, 1));
await browser.close();
