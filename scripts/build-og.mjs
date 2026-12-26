// Renders public/og-plan.png and og-link.png (1200x630), the link-preview images for plans and for
// places and events that have no photo of their own (functions/_lib/preview.ts), in the design
// language: ink, a glowing red line, Inter Tight. Uses the preinstalled Chromium (free).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const { chromium } = require('playwright');
const font = (pkg, file) =>
  readFileSync(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), file)).toString(
    'base64',
  );
const tight = font('@expo-google-fonts/inter-tight', '700Bold/InterTight_700Bold.ttf');
const inter = font('@expo-google-fonts/inter', '500Medium/Inter_500Medium.ttf');

const bars = Array.from({ length: 34 }, (_, i) => {
  const h = 120 + ((i * 97) % 260);
  return `<div class="bar" style="left:${i * 36 + 10}px;height:${h}px"></div>`;
}).join('');

const html = ({ over, title, cta, live }) => `<!doctype html><html><head><style>
@font-face{font-family:T;src:url(data:font/ttf;base64,${tight})}
@font-face{font-family:I;src:url(data:font/ttf;base64,${inter})}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#131211;color:#fff;overflow:hidden;position:relative;font-family:I}
.bar{position:absolute;bottom:0;width:3px;background:linear-gradient(#E3141F00,#E3141F55)}
svg{position:absolute;left:0;bottom:40px}
.wrap{position:absolute;left:72px;top:64px;right:72px}
.over{font-size:22px;letter-spacing:3px;color:#8A8D93;text-transform:uppercase}
h1{font-family:T;font-size:104px;line-height:100px;letter-spacing:-4px;margin-top:22px}
.arrow{color:#E3141F}
.live{position:absolute;right:72px;top:60px;background:#E3141F;border-radius:999px;padding:10px 22px;
 font-size:22px;font-family:T;letter-spacing:1px;box-shadow:0 0 40px #E3141F99;display:flex;gap:12px;align-items:center}
.dot{width:12px;height:12px;border-radius:6px;background:#fff}
.brand{position:absolute;left:72px;bottom:56px;font-family:T;font-size:40px;letter-spacing:-1px;display:flex;gap:14px;align-items:center}
svg.mark{position:static;width:48px;height:48px}
.cta{position:absolute;right:72px;bottom:62px;font-size:24px;color:#fff}
</style></head><body>${bars}
<svg width="1200" height="300" viewBox="0 0 1200 300">
<defs><filter id="g"><feGaussianBlur stdDeviation="9"/></filter></defs>
<path d="M0 240 C200 230 300 200 450 170 S700 140 820 100 S1050 60 1200 50" stroke="#E3141F" stroke-width="14" fill="none" filter="url(#g)" opacity=".8"/>
<path d="M0 240 C200 230 300 200 450 170 S700 140 820 100 S1050 60 1200 50" stroke="#FF5A61" stroke-width="4" fill="none"/>
<circle cx="820" cy="100" r="11" fill="#fff"/></svg>
<div class="wrap"><div class="over">${over}</div>
<h1>${title} <span class="arrow">→</span></h1></div>
${live ? '<div class="live"><div class="dot"></div>LIVE</div>' : ''}
<div class="brand"><svg class="mark" viewBox="360 352 533 533"><g fill="#fff"><circle cx="437" cy="422.5" r="70.5"/><path d="M375 573A62 62 0 0 1 498 573V598H601A26 26 0 0 1 601 650H518A20 20 0 0 0 498 670V824A61.5 61.5 0 0 1 375 824Z"/></g><g fill="#E3141F"><circle cx="817" cy="422.5" r="70.5"/><path d="M879 573A62 62 0 0 0 756 573V598H653A26 26 0 0 0 653 650H736A20 20 0 0 1 756 670V824A61.5 61.5 0 0 0 879 824Z"/></g></svg>Hangoutz</div><div class="cta">${cta}</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
for (const [file, words] of Object.entries({
  'og-plan.png': {
    over: 'Plan · Answer in 10 seconds',
    title: 'Where are we<br>going',
    cta: 'Yes · Maybe · No. No app needed.',
    live: true,
  },
  'og-link.png': {
    over: 'Found on Hangoutz',
    title: 'Want to<br>go',
    cta: 'Things to do in Singapore, with friends.',
    live: false,
  },
})) {
  await page.setContent(html(words));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(root, 'public', file) });
  console.log(`wrote public/${file}`);
}
await browser.close();
