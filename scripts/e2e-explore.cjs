// Layout check for Explore (master overhaul, brief P3): equal cards, no sideways scroll and
// aligned edges at phone, tablet, laptop and desktop widths and at browser zoom 25-125%.
//
//   pnpm preview:build            (demo build in dist-preview/; move .env aside first, see
//                                  docs/README.md)
//   node scripts/e2e-explore.cjs  (needs Playwright with Chromium; not part of `pnpm check`)
//
// Zoom is emulated the way the browser does it: a 1366px window at 50% zoom lays out at 2732
// CSS pixels. Exits 1 on any failure.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'dist-preview');
const TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};
const SIZES = [
  ['phone 390', 390, 900],
  ['tablet 820', 820, 900],
  ['laptop 1366', 1366, 900],
  ['desktop 1920', 1920, 1080],
  ['zoom 25%', 5464, 3600],
  ['zoom 50%', 2732, 1800],
  ['zoom 75%', 1821, 1200],
  ['zoom 125%', 1093, 720],
];

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
      let file = path.join(ROOT, path.normalize(p));
      if (!file.startsWith(ROOT)) file = path.join(ROOT, 'index.html');
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = fs.existsSync(`${file}.html`) ? `${file}.html` : path.join(ROOT, 'index.html');
      }
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, () => resolve(server));
  });
}

(async () => {
  if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
    console.error('No dist-preview/ build. Run `pnpm preview:build` first.');
    process.exit(1);
  }
  const server = await serve();
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const page = await (
    await browser.newContext({ viewport: { width: 1366, height: 900 } })
  ).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on(
    'console',
    (m) => m.type() === 'error' && errors.push(`console ${m.text().slice(0, 200)}`),
  );

  await page.goto(`${base}/`);
  await page
    .getByRole('button', { name: /Explore the demo/ })
    .first()
    .click({ timeout: 30000 });
  await page
    .getByRole('tab', { name: /Explore/ })
    .first()
    .click({ timeout: 30000 });
  await page.waitForSelector('[data-testid="explore-card"]', { timeout: 30000 });

  const failures = [];
  for (const [name, width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1000);
    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const cards = [...document.querySelectorAll('[data-testid="explore-card"]')]
        .slice(0, 12)
        .map((e) => e.getBoundingClientRect());
      // The page's own edges: the title on the left, the Filters button (end of the search row)
      // on the right. The search input itself sits inside a padded bar, so it is not an edge.
      const title = [...document.querySelectorAll('[role="heading"]')].find(
        (e) => e.textContent === 'Explore',
      );
      const filters = [...document.querySelectorAll('[role="button"],button')].find((e) =>
        /^Filters/.test(e.textContent ?? ''),
      );
      const s =
        title && filters
          ? {
              left: title.getBoundingClientRect().left,
              right: filters.getBoundingClientRect().right,
            }
          : null;
      return {
        overflow: doc.scrollWidth > doc.clientWidth + 1,
        cards: cards.length,
        // Cards are as tall as their row's longest; across rows only the width is the same.
        sizes: [...new Set(cards.map((r) => `${Math.round(r.width)}`))],
        ragged: cards.some((a) =>
          cards.some((b) => Math.abs(a.top - b.top) < 1 && Math.abs(a.height - b.height) > 1),
        ),
        searchLeft: s ? Math.round(s.left) : null,
        searchRight: s ? Math.round(s.right) : null,
        cardLeft: cards.length ? Math.round(Math.min(...cards.map((r) => r.left))) : null,
        cardRight: cards.length ? Math.round(Math.max(...cards.map((r) => r.right))) : null,
      };
    });
    const problems = [];
    if (m.overflow) problems.push('page scrolls sideways');
    if (!m.cards) problems.push('no cards');
    if (m.sizes.length > 1) problems.push(`cards differ in width: ${m.sizes.join(', ')}`);
    if (m.ragged) problems.push('cards in one row differ in height');
    if (m.searchLeft === null) problems.push('no title or Filters button');
    else if (Math.abs(m.searchLeft - m.cardLeft) > 1 || Math.abs(m.searchRight - m.cardRight) > 1)
      problems.push(
        `edges not aligned: title and Filters ${m.searchLeft}-${m.searchRight}, cards ${m.cardLeft}-${m.cardRight}`,
      );
    console.log(
      `${problems.length ? 'FAIL' : 'ok  '} ${name}: ${m.cards} cards ${m.sizes.join(' ')}`,
    );
    for (const p of problems) failures.push(`${name}: ${p}`);
  }
  for (const e of errors) failures.push(e);

  await browser.close();
  server.close();
  if (failures.length) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`);
    process.exit(1);
  }
  console.log('\nExplore layout: all sizes pass, no console errors.');
})();
