// Layout check for Explore ("ask anything"): the box in the middle of the page with its examples,
// and no sideways scroll, at phone, tablet, laptop and desktop widths and at browser zoom 25-125%.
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
  // Nothing outside this build is asked for: photos and weather are not what is being checked.
  await page.route(
    (u) => u.hostname !== 'localhost',
    (r) => r.abort(),
  );
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/ERR_(FAILED|TUNNEL)/.test(m.text()) &&
      errors.push(`console ${m.text().slice(0, 200)}`),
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
  const box = page.getByRole('textbox', { name: 'Ask for anything' });
  await box.waitFor({ timeout: 30000 });

  const failures = [];
  for (const [name, width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1000);
    const at = await box.boundingBox();
    const problems = [];
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      )
    )
      problems.push('page scrolls sideways');
    if (!at) problems.push('no box');
    else if (Math.abs(at.x + at.width / 2 - width / 2) > 30) problems.push('box not centred');
    for (const example of ['steak near me', 'somewhere to study', 'Pokémon', 'something spooky'])
      if (!(await page.getByRole('button', { name: example, exact: true }).isVisible()))
        problems.push(`example missing: ${example}`);
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name}`);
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
