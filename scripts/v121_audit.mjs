/**
 * V12.1 layout audit: text overlap, text overflow, and horizontal page overflow.
 * Programmatic, so it does not depend on how a screenshot compresses.
 *   PATH=~/.nvm/versions/node/v24.18.0/bin:$PATH node scripts/v121_audit.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = process.argv[2] || 'http://127.0.0.1:8099';
const PAGES = ['', 'about/', 'network/', 'people/', 'ai/', 'impact/', 'partnerships/', 'contact/'];
const LANGS = ['', 'zh/', 'fr/', 'de/', 'ru/'];
const WIDTHS = [1440, 1024, 768, 390];

mkdirSync('temp', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const findings = [];
const summary = [];

for (const width of WIDTHS) {
  for (const lang of LANGS) {
    for (const page of PAGES) {
      const url = `${BASE}/${lang}${page}`;
      const tab = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      tab.on('pageerror', (e) => errors.push(String(e)));
      let status = 0;
      try {
        const res = await tab.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        status = res?.status() ?? 0;
      } catch (err) {
        findings.push({ url, width, issue: 'navigation failed', detail: String(err).slice(0, 160) });
        await tab.close();
        continue;
      }
      await tab.waitForTimeout(250);

      const audit = await tab.evaluate(() => {
        const out = { overlap: [], overflowText: [], pageOverflow: 0, brokenImages: [], emptyLinks: 0 };

        // 1. horizontal page overflow
        out.pageOverflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);

        // 2. text boxes that overflow their own container
        const nodes = [...document.querySelectorAll('h1, h2, h3, p, li, .tag, .btn, .textlink')];
        for (const el of nodes) {
          if (!el.textContent || !el.textContent.trim()) continue;
          if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'hidden') {
            out.overflowText.push({
              tag: el.tagName.toLowerCase(),
              cls: (el.className || '').toString().slice(0, 60),
              delta: el.scrollWidth - el.clientWidth,
              text: el.textContent.trim().slice(0, 60),
            });
          }
        }

        // 3. sibling text boxes that visually collide (same section, different columns)
        const sections = [...document.querySelectorAll('section')];
        for (const section of sections) {
          const items = [...section.querySelectorAll('h2, h3, p')].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 12 && r.height > 8;
          });
          for (let i = 0; i < items.length; i += 1) {
            const a = items[i].getBoundingClientRect();
            for (let j = i + 1; j < items.length; j += 1) {
              const b = items[j].getBoundingClientRect();
              const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              // a real collision needs meaningful overlap on both axes and no
              // parent/child relationship between the two boxes
              // A pair living in different cells of the same grid/flex container is
              // laid out by the browser, not colliding: only report boxes that share
              // a plain block-flow ancestor.
              const planned = (() => {
                let p = items[i].parentElement;
                while (p && p !== section.parentElement) {
                  if (items[j].parentElement === p || p.contains(items[j])) {
                    const d = getComputedStyle(p).display;
                    if (d.includes('grid') || d.includes('flex')) return true;
                  }
                  p = p.parentElement;
                }
                return false;
              })();
              if (ix > 20 && iy > 20 && !planned && !items[i].contains(items[j]) && !items[j].contains(items[i])) {
                out.overlap.push({
                  a: items[i].textContent.trim().slice(0, 40),
                  b: items[j].textContent.trim().slice(0, 40),
                  ix: Math.round(ix),
                  iy: Math.round(iy),
                });
              }
            }
          }
        }

        // 4. images that failed to load
        for (const img of document.images) {
          if (img.complete && img.naturalWidth === 0) out.brokenImages.push(img.currentSrc || img.src);
        }

        return out;
      });

      // dedupe overlap noise: report at most 3 per page
      const overlaps = audit.overlap.slice(0, 3);
      summary.push({
        url: url.replace(BASE, ''),
        width,
        status,
        pageOverflow: audit.pageOverflow,
        overflowText: audit.overflowText.length,
        overlap: overlaps.length,
        brokenImages: audit.brokenImages.length,
        jsErrors: errors.length,
      });
      if (audit.pageOverflow > 1 || audit.overflowText.length || overlaps.length || audit.brokenImages.length || !status || errors.length) {
        findings.push({
          url: url.replace(BASE, ''),
          width,
          status,
          pageOverflow: audit.pageOverflow,
          overflowText: audit.overflowText.slice(0, 3),
          overlap: overlaps,
          brokenImages: audit.brokenImages.slice(0, 3),
          jsErrors: errors.slice(0, 2),
        });
      }
      await tab.close();
    }
  }
}

await browser.close();
writeFileSync('temp/v121_audit.json', JSON.stringify({ base: BASE, summary, findings }, null, 1));
const bad = summary.filter((r) => r.pageOverflow > 1 || r.overflowText || r.overlap || !r.status || r.jsErrors || r.brokenImages);
console.log(`checked ${summary.length} page/width combos, problems: ${bad.length}`);
for (const f of findings.slice(0, 12)) console.log(JSON.stringify(f).slice(0, 420));
