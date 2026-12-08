/**
 * V15 content parity check: compare the reference prototype (safe mode) text with the
 * production build text for each of the eight pages. Reports reference sentences that
 * never appear in production, to catch dropped content.
 *   node scripts/v15_parity.mjs
 */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const serve = async (root, port) => {
  const server = createServer(async (req, res) => {
    try {
      const url = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = normalize(join(root, url));
      if (url.endsWith('/')) file = join(file, 'index.html');
      const buf = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise((r) => server.listen(port, r));
  return server;
};

const PROT = '/Users/will/Library/Application Support/com.tencent.mac.marvis/MarvisData/User/oAN1i2fcQJNj1f_HZfDS2GGaMJ_g/workspace/conv_ad2f13728c254718ab0738c9674e9e48/temp/v15pkg/x/prototype';
const DIST = 'dist';
const s1 = await serve(PROT, 4831);
const s2 = await serve(DIST, 4832);

const ROUTES = [
  ['home', 'home?lang=en&mode=safe', '/'],
  ['about', 'about?lang=en&mode=safe', '/about/'],
  ['network', 'network?lang=en&mode=safe', '/network/'],
  ['teams', 'teams?lang=en&mode=safe', '/people/'],
  ['ai', 'ai?lang=en&mode=safe', '/ai/'],
  ['work', 'work?lang=en&mode=safe', '/impact/'],
  ['partners', 'partners?lang=en&mode=safe', '/partnerships/'],
  ['contact', 'contact?lang=en&mode=safe', '/contact/'],
];

const norm = (s) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/[·∙]/g, ' ')
    .trim();

const sentences = (t) =>
  norm(t)
    .split(/(?<=[.!?。！？])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 12);

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const out = [];

for (const [name, hash, path] of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const ref = await ctx.newPage();
  await ref.goto(`http://127.0.0.1:4831/index.html#${hash}`, { waitUntil: 'domcontentloaded' });
  await ref.waitForTimeout(600);
  const refText = await ref.evaluate(() => (document.querySelector('#app')?.innerText ?? document.body.innerText));
  const prod = await ctx.newPage();
  await prod.goto(`http://127.0.0.1:4832${path}`, { waitUntil: 'domcontentloaded' });
  await prod.waitForTimeout(350);
  const prodText = await prod.evaluate(() => document.querySelector('main')?.innerText ?? document.body.innerText);
  const prodNorm = norm(prodText);
  const missing = sentences(refText).filter((s) => !prodNorm.includes(s.slice(0, Math.min(48, s.length))));
  out.push({ page: name, refSentences: sentences(refText).length, missing: missing.slice(0, 14) });
  await ctx.close();
}

await browser.close();
s1.close();
s2.close();
await mkdir('temp', { recursive: true });
await writeFile('temp/v15_parity.json', JSON.stringify(out, null, 2));
for (const row of out) {
  console.log(`\n## ${row.page}  ref=${row.refSentences}  missing=${row.missing.length}`);
  row.missing.forEach((m) => console.log('  -', m.slice(0, 110)));
}
