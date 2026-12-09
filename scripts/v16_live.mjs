/**
 * V16 live acceptance: crawls every public page on www.singaporeyouth.com, records status,
 * horizontal overflow, broken images, console/page errors, canonical/hreflang coverage and
 * V16 section markers, then writes temp/v16_live.json.
 *   node scripts/v15_live.mjs [--shots]
 */
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';

const BASE = 'https://www.singaporeyouth.com';
const LANGS = ['', 'zh', 'fr', 'de', 'ru'];
const PAGES = {
  home: '',
  about: 'about/',
  network: 'network/',
  teams: 'people/',
  ai: 'ai/',
  work: 'impact/',
  partners: 'partnerships/',
  contact: 'contact/',
};
const WIDTHS = [1440, 390];
const WANT_SHOTS = process.argv.includes('--shots');

const url = (lang, slug) => `${BASE}/${lang ? `${lang}/` : ''}${slug}`;

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

const records = [];
const errors = [];

async function auditPage(lang, key, slug, width) {
  const page = await browser.newPage({ viewport: { width, height: width > 900 ? 1000 : 844 } });
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  const target = url(lang, slug);
  let status = 0;
  try {
    const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 });
    status = response ? response.status() : 0;
    await page.waitForTimeout(600);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 80));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(400);

    const data = await page.evaluate(() => {
      const broken = Array.from(document.images)
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.currentSrc || img.src)
        .slice(0, 5);
      const overflow = [];
      const vw = document.documentElement.clientWidth;
      document.querySelectorAll('body *').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (el.closest('.skip')) return;
        if (r.right > vw + 1.5 || r.left < -1.5) {
          overflow.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className || '').slice(0, 60),
            right: Math.round(r.right),
            left: Math.round(r.left),
          });
        }
      });
      return {
        title: document.title,
        h1: document.querySelector('h1')?.textContent?.trim() || '',
        docWidth: document.documentElement.scrollWidth,
        clientWidth: vw,
        broken,
        overflow: overflow.slice(0, 6),
        hreflang: document.querySelectorAll('link[rel="alternate"][hreflang]').length,
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '',
        v16Markers: ['immersive-hero', 'partner-mast', 'ai-orbit-nav', 'pathway-browser'].filter((c) => document.querySelector(`.${c}`)).length,
        bodyChars: (document.querySelector('main')?.innerText || '').length,
      };
    });

    const horizontal = data.docWidth - data.clientWidth;
    records.push({
      lang: lang || 'en',
      page: key,
      width,
      url: target,
      status,
      ...data,
      horizontal: horizontal > 1 ? horizontal : 0,
      consoleErrors,
    });

    if (WANT_SHOTS && width === 1440) {
      await mkdir('screenshots/v16-live', { recursive: true });
      await page.screenshot({
        path: `screenshots/v16-live/${key}-${lang || 'en'}-1440.png`,
        fullPage: false,
      });
    }
  } catch (err) {
    errors.push({ url: target, width, error: String(err).slice(0, 200) });
    records.push({ lang: lang || 'en', page: key, width, url: target, status, error: String(err).slice(0, 200) });
  } finally {
    await page.close();
  }
}

for (const lang of LANGS) {
  for (const [key, slug] of Object.entries(PAGES)) {
    for (const width of WIDTHS) {
      await auditPage(lang, key, slug, width);
      process.stdout.write('.');
    }
  }
}
console.log('');

// sitemap coverage check
let sitemapCount = 0;
try {
  const xml = await (await fetch(`${BASE}/sitemap-0.xml`)).text();
  sitemapCount = (xml.match(/<loc>/g) || []).length;
} catch {
  sitemapCount = -1;
}

await browser.close();

const failing = records.filter(
  (r) => !r.status || r.status !== 200 || r.horizontal || r.broken?.length || r.consoleErrors?.length,
);
const summary = {
  checkedAt: new Date().toISOString(),
  base: BASE,
  pages: records.length,
  notOk: records.filter((r) => r.status !== 200).map((r) => `${r.url} (${r.status})`),
  overflow: records.filter((r) => r.horizontal).map((r) => `${r.lang}/${r.page}@${r.width}=+${r.horizontal}`),
  brokenImages: records.filter((r) => r.broken?.length).map((r) => `${r.lang}/${r.page}@${r.width}`),
  jsErrors: records.filter((r) => r.consoleErrors?.length).map((r) => `${r.lang}/${r.page}@${r.width}: ${r.consoleErrors[0]}`),
  noHreflang: records.filter((r) => (r.hreflang || 0) < 5).map((r) => `${r.lang}/${r.page}@${r.width}`),
  noCanonical: records.filter((r) => !r.canonical).map((r) => `${r.lang}/${r.page}@${r.width}`),
  thinPages: records.filter((r) => (r.bodyChars || 0) < 400).map((r) => `${r.lang}/${r.page}@${r.width}=${r.bodyChars}`),
  sitemapUrls: sitemapCount,
  fetchErrors: errors,
  records,
};

const out = 'temp/v16_live.json';
await mkdir('temp', { recursive: true });
await writeFile(out, JSON.stringify(summary, null, 2));

console.log(`pages audited: ${summary.pages}  failing: ${failing.length}`);
console.log(`notOk=${JSON.stringify(summary.notOk)}`);
console.log(`overflow=${JSON.stringify(summary.overflow)}`);
console.log(`broken=${JSON.stringify(summary.brokenImages)}`);
console.log(`jsErrors=${JSON.stringify(summary.jsErrors)}`);
console.log(`noHreflang=${summary.noHreflang.length} noCanonical=${summary.noCanonical.length} thin=${summary.thinPages.length}`);
console.log(`sitemapUrls=${summary.sitemapUrls}  written ${out}`);
