/**
 * V15 interaction QA: verifies the server-rendered directory and the client takeover
 * (search, region filter, pagination, map panel) on the built site.
 *   node scripts/v15_interactions.mjs
 */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
};

const server = createServer(async (req, res) => {
  try {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let file = normalize(join('dist', url));
    if (url.endsWith('/')) file = join(file, 'index.html');
    const buf = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((r) => server.listen(4835, r));

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const results = [];

const check = (name, expected, actual) =>
  results.push({ name, expected, actual, ok: expected === actual });

// 1. network: cards render server-side, paging works, map panel switches
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:4835/network/', { waitUntil: 'load' });
  check('network cards after load', 12, await page.locator('#directory .country').count());
  check('network count text', true, (await page.locator('#count').innerText()).includes('36'));
  check('network panel country', true, (await page.locator('#countryDetail h3').innerText()).trim() === 'Singapore');
  await page.locator('#pager button[data-page="2"]').click();
  await page.waitForTimeout(200);
  check('network page 2 count', 12, await page.locator('#directory .country').count());
  check('network pager label', true, (await page.locator('#pager span').innerText()).includes('2'));
  await page.locator('#directory button[data-select]').first().click();
  await page.waitForTimeout(200);
  check(
    'network pin click updates panel',
    true,
    (await page.locator('#countryDetail h3').innerText()).length > 0,
  );
  await page.fill('#search', 'kenya');
  await page.waitForTimeout(250);
  check('network search narrows', 1, await page.locator('#directory .country').count());
  check('network search panel', true, (await page.locator('#countryDetail h3').innerText()).includes('Kenya'));
  await page.fill('#search', 'zzzz');
  await page.waitForTimeout(250);
  check('network empty state', 1, await page.locator('#directory .empty').count());
  check('network no js errors', 0, errors.length);
  await page.close();
}

// 2. people: SSR roster rows, region filter, pagination
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:4835/people/', { waitUntil: 'load' });
  check('teams cards after load', 12, await page.locator('#directory .team').count());
  check('teams count text', 'Showing 12 of 36 countries', (await page.locator('#count').innerText()).trim());
  await page.selectOption('#region', 'europe');
  await page.waitForTimeout(250);
  const europeCards = await page.locator('#directory .team').count();
  check('teams region filter', true, europeCards > 0 && europeCards < 12);
  await page.selectOption('#region', '');
  await page.waitForTimeout(200);
  await page.locator('#pager button[data-page="2"]').click();
  await page.waitForTimeout(250);
  check('teams page 2', 12, await page.locator('#directory .team').count());
  check('teams pending note present', true, (await page.locator('.member-pending').count()) > 0);
  check('teams no js errors', 0, errors.length);
  await page.close();
}

// 3. no-JS fallback: directory content must exist in the served HTML
{
  const html = await readFile('dist/people/index.html', 'utf8');
  check('teams ssr rows in html', 12, (html.match(/class="team" data-code=/g) || []).length);
  const net = await readFile('dist/network/index.html', 'utf8');
  check('network ssr rows in html', 12, (net.match(/<article class="country">/g) || []).length);
  check('network ssr panel name', true, net.includes('<h3>Singapore</h3>'));
}

// 4. other client behaviours: AI areas, case filter, contact draft
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://127.0.0.1:4835/ai/', { waitUntil: 'load' });
  const before = (await page.locator('#aiDetail h3').innerText()).trim();
  await page.locator('[data-area="3"]').click();
  await page.waitForTimeout(200);
  const after = (await page.locator('#aiDetail h3').innerText()).trim();
  check('ai area switcher changes panel', true, before !== after);
  await page.goto('http://127.0.0.1:4835/impact/', { waitUntil: 'load' });
  const allCases = await page.locator('#caseResults .featurestory, #caseResults .work-feature').count();
  await page.goto('http://127.0.0.1:4835/contact/', { waitUntil: 'load' });
  await page.fill('#name', 'Test Person');
  await page.fill('#organisation', 'SYC Test Org');
  await page.fill('#email', 'test@example.com');
  await page.fill('#subject', 'Partnership enquiry');
  await page.fill('#message', 'Testing the draft builder.');
  await page.locator('#copyDraft').click();
  await page.waitForTimeout(300);
  const draftText = await page.locator('#plainDraft').innerText().catch(() => '');
  check('contact draft preview fills', true, draftText.includes('Test Person') && draftText.length > 40);
  check('ai/contact no js errors', 0, errors.length);
  results.push({ name: 'impact case stories rendered', expected: '>0', actual: String(allCases), ok: allCases > 0 });
  await page.close();
}

await browser.close();
server.close();

let failed = 0;
for (const row of results) {
  if (!row.ok) failed += 1;
  console.log(`${row.ok ? 'PASS' : 'FAIL'}  ${row.name}  (expected ${row.expected}, got ${row.actual})`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exitCode = failed ? 1 : 0;
