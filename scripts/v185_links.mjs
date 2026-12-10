// V18.5 link integrity crawl over 40 routes. Usage: node scripts/v185_links.mjs [baseUrl] [outJson]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const BASE = process.argv[2] || 'https://www.singaporeyouth.com';
const OUT = process.argv[3] || 'output/v185-live/links.json';
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
const LANGS = ['', '/zh', '/fr', '/de', '/ru'];
const PAGES = ['/', '/about/', '/network/', '/people/', '/impact/', '/ai/', '/partnerships/', '/contact/'];
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const internal = new Map(), external = new Map();
for (const lg of LANGS) for (const p of PAGES) {
  await page.goto(BASE + lg + p, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href));
  for (const h of hrefs) {
    if (!h || h.startsWith('javascript:') || h.startsWith('mailto:') || h.startsWith('tel:')) continue;
    const u = new URL(h);
    if (u.origin === new URL(BASE).origin) internal.set(u.pathname + u.search, (internal.get(u.pathname + u.search) || 0) + 1);
    else external.set(u.origin + u.pathname, 1);
  }
}
const out = { internalCount: internal.size, externalCount: external.size, internalBroken: [], externalBroken: [], internal: [...internal].sort((a, b) => b[1] - a[1]).slice(0, 60), external: [...external.keys()] };
const req = ctx.request;
for (const p of internal.keys()) {
  const r = await req.get(BASE + p, { maxRedirects: 3 });
  if (r.status() >= 400) out.internalBroken.push([p, r.status()]);
}
for (const u of external.keys()) {
  try { const r = await req.get(u, { timeout: 20000, maxRedirects: 5 }); if (r.status() >= 400) out.externalBroken.push([u, r.status()]); }
  catch (e) { out.externalBroken.push([u, String(e).slice(0, 60)]); }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ internalCount: out.internalCount, externalCount: out.externalCount, internalBroken: out.internalBroken, externalBroken: out.externalBroken, external: out.external }, null, 1));
await browser.close();
