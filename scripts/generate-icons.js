// Placeholder app icons in the design language, from the same geometry as LogoMark.
// Usage: node scripts/generate-icons.js   (Phase 6 replaces these with final artwork)
const { chromium } = require('playwright');
const path = require('path');
const out = path.join(__dirname, '..', 'assets', 'images');
const mark = (fg, red, scale = 1, dx = 0, dy = 0) => `
  <g transform="translate(${dx} ${dy}) scale(${scale})">
    <path d="M9 42 C 9 28, 15 20, 24 17" stroke="${fg}" stroke-width="6" stroke-linecap="round" fill="none"/>
    <path d="M39 42 C 39 28, 33 20, 24 17" stroke="${red}" stroke-width="6" stroke-linecap="round" fill="none"/>
    <circle cx="24" cy="8" r="4.5" fill="${red}"/></g>`;
const svg = (size, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${bg ? `<rect width="48" height="48" fill="${bg}"/>` : ''}${body}</svg>`;
const files = [
  // iOS/universal icon: full-bleed ink, mark at ~62% (iOS applies its own rounded mask).
  ['icon.png', 1024, svg(1024, mark('#FFFFFF', '#E3141F', 0.62, 9.1, 9.6), '#111214')],
  // Android adaptive foreground: mark inside the 66% safe zone, transparent background.
  ['android-icon-foreground.png', 1024, svg(1024, mark('#FFFFFF', '#E3141F', 0.5, 12, 12.5))],
  ['android-icon-monochrome.png', 1024, svg(1024, mark('#000000', '#000000', 0.5, 12, 12.5))],
  ['splash-icon.png', 512, svg(512, mark('#FFFFFF', '#E3141F', 0.9, 2.4, 2.6))],
  ['favicon.png', 48, svg(48, mark('#FFFFFF', '#E3141F', 0.72, 6.7, 7.2), '#111214')],
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, s] of files) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${s}</body></html>`);
    await p.locator('svg').screenshot({ path: path.join(out, name), omitBackground: true });
  }
  await b.close();
  console.log('icons written to', out);
})();
