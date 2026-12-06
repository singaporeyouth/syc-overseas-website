/**
 * V12.1 live verification against www.singaporeyouth.com.
 * Checks all 40 pages (5 languages x 8 pages), captures per-language
 * screenshots, measures translation coverage against the English source and
 * audits SEO plus small-screen overflow on the deployed build.
 *   node scripts/v121_live.mjs
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://www.singaporeyouth.com';
const LANGS = [['en', ''], ['zh', '/zh'], ['fr', '/fr'], ['de', '/de'], ['ru', '/ru']];
const PAGES = ['', 'about/', 'network/', 'people/', 'ai/', 'impact/', 'partnerships/', 'contact/'];
const OUT = 'screenshots/v121-live';
mkdirSync(OUT, { recursive: true });

// Strings that stay in Latin script / English on purpose: brand marks, entity
// names, platform names, and the language switcher itself.
const KEEP = [
  'Singapore Youth Community', 'SYC', 'YOUTH X UNI', 'YOUTH X', 'YOUTH AI OS', 'Global Youth',
  'Europe Forum', 'AI', 'EN', 'ZH', 'FR', 'DE', 'RU', 'English', '中文', 'Français', 'Deutsch', 'Русский',
  'SINGAPORE', 'Global Youth Summit', 'Youth X', 'United Nations', 'UN', 'SDG', 'ESG', 'FAQ', 'Email',
  'contact@singaporeyouth.com', 'partnerships@singaporeyouth.com', '© Singapore Youth Community.',
  // Words spelled the same in the target language, and entity names kept in
  // Latin script on purpose: correct output, not English fallback.
  'Menu', 'Contribution', 'Organisation', 'Message', 'Zhejiang Zhongshu Engine',
  'Kenya', 'Canada', 'Nigeria', 'Ghana', 'India', 'Indonesia', 'Malaysia',
];

// Country chips render as "KEKenya3" (ISO code + local name + member count);
// the concatenation defeats both the word lists above, so skip that shape.
const isChipArtifact = (line) => /^[A-Z]{2}\p{Lu}.*\d$/u.test(line);

// Country and role names that are spelled identically in several languages
// (Canada, Menu, Japan ...) are correct translations, not fallbacks.
const labelVocab = (() => {
  const words = new Set();
  for (const file of ['src/content/v12/country-labels.json', 'src/content/v12/role-labels.json']) {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      for (const entry of Object.values(data)) {
        for (const value of Object.values(entry || {})) {
          if (typeof value === 'string') words.add(value.trim());
        }
      }
    } catch { /* optional */ }
  }
  return words;
})();

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

const pages = [];
const errors = [];

for (const [lang, prefix] of LANGS) {
  for (const page of PAGES) {
    const path = `${prefix}/${page}`.replace(/\/+/g, '/');
    const url = ORIGIN + path;
    const tab = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const jsErrors = [];
    tab.on('pageerror', (e) => jsErrors.push(String(e)));
    let res;
    try {
      res = await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await tab.waitForTimeout(350);
    } catch (e) {
      errors.push({ url, error: String(e).slice(0, 120) });
      pages.push({ lang, page: page || 'home', url, status: 'nav-error' });
      await tab.close();
      continue;
    }
    const info = await tab.evaluate(() => {
      const lines = [...document.querySelectorAll('h1,h2,h3,h4,p,li,span.tag,span.eyebrow,a.btn,button,label,figcaption,td,th')]
        .filter((el) => !el.closest('script,style,noscript'))
        .map((el) => el.textContent || '')
        .map((t) => t.replace(/\s+/g, ' ').trim())
        .filter((t) => t.length > 2 && /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u4e00-\u9FFF]/.test(t));
      return {
        htmlLang: document.documentElement.lang,
        title: document.title,
        h1: (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim(),
        canonical: document.querySelector('link[rel=canonical]')?.href || '',
        hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang),
        height: document.body.scrollHeight,
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
        lines: [...new Set(lines)],
        sections: [...document.querySelectorAll('main section[id]')].map((s) => s.id),
      };
    });
    pages.push({ lang, page: page || 'home', url, status: res?.status() || 0, ...info, jsErrors });
    if (page === '' || page === 'ai/' || page === 'about/') {
      await tab.screenshot({ path: `${OUT}/${lang}-${page ? page.replace('/', '') : 'home'}.png`, fullPage: true });
    }
    await tab.close();
  }
}

// translation coverage: for every non-English page, compare its text lines with
// the English page of the same route. A line counts as untranslated when it is
// byte-identical to an English line and not on the keep list.
const coverage = [];
for (const [lang] of LANGS.filter(([l]) => l !== 'en')) {
  let total = 0;
  let fallback = 0;
  const samples = [];
  for (const page of PAGES) {
    const en = pages.find((p) => p.lang === 'en' && p.page === (page || 'home'));
    const tr = pages.find((p) => p.lang === lang && p.page === (page || 'home'));
    if (!en || !tr || !tr.lines) continue;
    const enSet = new Set(en.lines);
    for (const line of tr.lines) {
      if (isChipArtifact(line)) continue;
      total += 1;
      const kept = KEEP.some((k) => line === k || line.includes(k)) || labelVocab.has(line);
      if (enSet.has(line) && !kept) {
        fallback += 1;
        if (samples.length < 12) samples.push({ page: page || 'home', line: line.slice(0, 70) });
      }
    }
  }
  coverage.push({ lang, total, fallback, rate: total ? Math.round((1 - fallback / total) * 10000) / 100 : 100, samples });
}

// mobile pass on the deployed build
const mobile = [];
for (const [lang, prefix] of LANGS) {
  for (const page of ['', 'network/', 'ai/']) {
    const url = ORIGIN + `${prefix}/${page}`.replace(/\/+/g, '/');
    const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await tab.waitForTimeout(300);
      mobile.push(await tab.evaluate(() => ({
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        height: document.body.scrollHeight,
      })));
      mobile[mobile.length - 1].url = url;
    } catch (e) {
      mobile.push({ url, error: String(e).slice(0, 80) });
    }
    await tab.close();
  }
  if (lang === 'fr') {
    const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await tab.goto(`${ORIGIN}/fr/`, { waitUntil: 'domcontentloaded' });
    await tab.waitForTimeout(400);
    await tab.screenshot({ path: `${OUT}/fr-home-390.png`, fullPage: true });
    await tab.close();
  }
}

// sitemap + robots
const sm = await fetch(`${ORIGIN}/sitemap-0.xml`).then((r) => r.text()).catch(() => '');
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sitemap = {
  total: urls.length,
  hasJaKo: urls.some((u) => /\/(ja|ko)\//.test(u)),
  langs: [...new Set(urls.map((u) => (u.match(/singaporeyouth\.com\/(zh|fr|de|ru)\//) || [, 'en'])[1]))],
};

await browser.close();

const report = {
  checkedAt: new Date().toISOString(),
  pages: pages.map(({ lines, ...rest }) => rest),
  summary: {
    total: pages.length,
    ok: pages.filter((p) => p.status === 200).length,
    notOk: pages.filter((p) => p.status !== 200).map((p) => `${p.lang}${p.page}:${p.status}`),
    overflow: pages.filter((p) => p.overflow > 0).map((p) => `${p.lang}/${p.page}`),
    broken: pages.filter((p) => p.broken?.length).map((p) => `${p.lang}/${p.page}`),
    jsErrors: pages.filter((p) => p.jsErrors?.length).map((p) => `${p.lang}/${p.page}`),
    noHreflang: pages.filter((p) => (p.hreflang || []).length < 5).map((p) => `${p.lang}/${p.page}`),
    noCanonical: pages.filter((p) => !p.canonical).map((p) => `${p.lang}/${p.page}`),
    heights: Object.fromEntries(LANGS.map(([l]) => [l, pages.filter((p) => p.lang === l).map((p) => `${p.page}:${p.height}`)])),
  },
  coverage,
  mobile,
  sitemap,
  errors,
};
writeFileSync('temp/v121_live.json', JSON.stringify(report, null, 1));
console.log(JSON.stringify({ summary: report.summary, coverage, mobile, sitemap }, null, 1));
