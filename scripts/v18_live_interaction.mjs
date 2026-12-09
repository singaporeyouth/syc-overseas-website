import { chromium } from 'playwright-core';
const BASE = 'https://www.singaporeyouth.com';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const results = [];
const check = (n, ok, d = '') => results.push({ name: n, ok: !!ok, detail: d });
const errs = [];
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
const go = async (r) => { await p.goto(BASE + r, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800); };

// home: map pins -> detail
await go('/');
const pins = await p.$$('.map-pin[data-pin]');
check('home map pins', pins.length > 0, `pins=${pins.length}`);
const beforePin = await p.$eval('#mapSelect', (e) => e.value).catch(() => '');
if (pins.length) {
  const target = await p.$('.map-pin[data-pin="JP"]');
  await (target || pins[Math.min(5, pins.length - 1)]).click({ force: true });
  await p.waitForTimeout(800);
  const afterPin = await p.$eval('#mapSelect', (e) => e.value).catch(() => '');
  const pressed = await p.$$eval('.map-pin[aria-pressed="true"]', (e) => e.map((x) => x.dataset.pin));
  check('map pin selection drives country state', afterPin === 'JP' && pressed.includes('JP'), `${beforePin} -> ${afterPin}, pressed=${pressed.join('/')}`);
}
const selectOpts = await p.$$eval('#mapSelect option', (o) => o.length).catch(() => 0);
check('map country selector options', selectOpts >= 30, `options=${selectOpts}`);
const langOptions = await p.$$eval('#language option', (o) => o.map((x) => `${x.value}`));
check('language switcher offers 5 locales', langOptions.length === 5, langOptions.join(','));
await p.selectOption('#language', 'zh').catch(() => {});
await p.waitForTimeout(1200);
const zhTitle = await p.title();
const zhLang = await p.evaluate(() => document.documentElement.lang);
check('switch to Chinese renders zh page and keeps state', /[\u4e00-\u9fa5]/.test(zhTitle) && /zh/.test(zhLang), `${zhTitle} | ${zhLang} | ${p.url()}`);
await go('/');

// network: filter bar + map detail
await go('/network/');
const netPins = await p.$$('.map-pin[data-pin]');
check('network map pins', netPins.length > 0, `pins=${netPins.length}`);
const filters = await p.$$('.filterbar button, .filterbar [role="button"], .filterbar a');
check('network region filters', filters.length > 0, `filters=${filters.length}`);
if (filters.length > 1) {
  const listBefore = await p.$$eval('[data-country], .country-row, .country-list li', (e) => e.length).catch(() => 0);
  await filters[1].click({ force: true });
  await p.waitForTimeout(600);
  check('network filter click keeps page alive', (await p.$$eval('section', (e) => e.length)) > 2, `rows=${listBefore}`);
}

// impact: story filters + story detail
await go('/impact/');
const sf = await p.$$('[data-story-filter]');
check('impact story filters', sf.length > 1, `filters=${sf.length}`);
const cardsBefore = await p.$$eval('.story-card', (e) => e.length);
if (sf.length > 1) {
  await sf[1].click({ force: true });
  await p.waitForTimeout(700);
  const cardsAfter = await p.$$eval('.story-card', (e) => e.length);
  check('story filter narrows results', cardsAfter > 0 && cardsAfter <= cardsBefore, `before=${cardsBefore} after=${cardsAfter}`);
}
const storyLink = await p.$('.story-card a[href], .big-story a[href]');
check('story detail link exists', !!storyLink, storyLink ? await storyLink.getAttribute('href') : 'none');

// ai: topic pills
await go('/ai/');
const topics = await p.$$('[data-topic]');
check('ai topic controls', topics.length > 1, `topics=${topics.length}`);
if (topics.length > 1) {
  await topics[topics.length - 1].click({ force: true });
  await p.waitForTimeout(600);
  check('ai topic switch keeps sections', (await p.$$eval('section', (e) => e.length)) > 3);
}

// people: pending roster state
await go('/people/');
const peopleText = await p.$eval('main', (e) => e.textContent.replace(/\s+/g, ' ').trim());
check('people page states roster pending (no fabricated names)', /pending|awaiting|published when|not yet|to be announced|in progress/i.test(peopleText), peopleText.slice(0, 90));

// partnerships
await go('/partnerships/');
const partnerNodes = await p.$$('.partner, .partner-card, [class*="partner-"]');
check('partner entries rendered', partnerNodes.length > 0, `nodes=${partnerNodes.length}`);

// contact: form behaviour
await go('/contact/');
const fields = await p.$$('form input, form textarea, form select');
check('contact fields', fields.length >= 5, `fields=${fields.length}`);
await p.selectOption('#topic', 'partnership').catch(() => {});
await p.waitForTimeout(400);
const recipient = await p.$eval('#recipient', (e) => e.textContent.trim()).catch(() => '');
check('enquiry topic switches recipient', recipient.length > 5, recipient);
const mailto = await p.$$eval('a[href^="mailto:"]', (a) => a.map((x) => x.getAttribute('href')));
check('mailto routes', mailto.length >= 1, mailto.slice(0, 2).join(','));

// mobile: menu + overflow + tap targets
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const mp = await mctx.newPage();
for (const [key, r] of [['home', '/'], ['people', '/people/'], ['contact', '/contact/']]) {
  await mp.goto(BASE + r, { waitUntil: 'load', timeout: 60000 });
  await mp.waitForTimeout(700);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`mobile no horizontal overflow ${key}`, overflow <= 1, `overflow=${overflow}px`);
}
await mp.goto(BASE + '/', { waitUntil: 'load' });
await mp.waitForTimeout(700);
await mp.click('#mobileToggle', { force: true });
await mp.waitForTimeout(700);
const menuOpen = await mp.evaluate(() => {
  const nav = document.querySelector('.nav, .menu, .site-nav, #nav');
  return {
    expanded: document.querySelector('#mobileToggle')?.getAttribute('aria-expanded'),
    bodyCls: document.body.className,
    visibleLinks: [...document.querySelectorAll('header a, .nav a')].filter((a) => a.getBoundingClientRect().height > 0).length,
  };
});
check('mobile menu opens', menuOpen.expanded === 'true' || /open/.test(menuOpen.bodyCls) || menuOpen.visibleLinks > 3, JSON.stringify(menuOpen));
await mctx.close();
check('no console errors', errs.length === 0, errs.slice(0, 2).join(' | '));
await ctx.close();
await b.close();
const pass = results.filter((r) => r.ok).length;
console.log(JSON.stringify({ total: results.length, pass, results }, null, 1));
