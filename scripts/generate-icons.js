// The app icons, from the same shape as LogoMark (src/components/Logo.tsx).
// Usage: node scripts/generate-icons.js
const { chromium } = require('playwright');
const path = require('path');
const out = path.join(__dirname, '..', 'assets', 'images');
// The mark on a 48 grid, `share` of the picture's width, in the middle.
const mark = (fg, red, share) => {
  const k = (48 * share) / 533;
  return `
  <g transform="translate(24 24) scale(${k}) translate(-627 -618.5)">
    <g fill="${fg}"><circle cx="437" cy="422.5" r="70.5"/><path d="M375 573A62 62 0 0 1 498 573V598H601A26 26 0 0 1 601 650H518A20 20 0 0 0 498 670V824A61.5 61.5 0 0 1 375 824Z"/></g>
    <g fill="${red}"><circle cx="817" cy="422.5" r="70.5"/><path d="M879 573A62 62 0 0 0 756 573V598H653A26 26 0 0 0 653 650H736A20 20 0 0 1 756 670V824A61.5 61.5 0 0 0 879 824Z"/></g></g>`;
};
const svg = (size, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">${bg ? `<rect width="48" height="48" fill="${bg}"/>` : ''}${body}</svg>`;
const INK = '#131211';
const files = [
  // iOS/universal icon: full-bleed ink (iOS applies its own rounded mask).
  ['icon.png', 1024, svg(1024, mark('#FFFFFF', '#E3141F', 0.6), INK)],
  // Android adaptive foreground: mark inside the 66% safe zone, transparent background.
  ['android-icon-foreground.png', 1024, svg(1024, mark('#FFFFFF', '#E3141F', 0.44))],
  ['android-icon-monochrome.png', 1024, svg(1024, mark('#000000', '#000000', 0.44))],
  ['splash-icon.png', 512, svg(512, mark('#FFFFFF', '#E3141F', 0.86))],
  // Bigger in its square: a browser tab is 16 pixels wide.
  ['favicon.png', 48, svg(48, mark('#FFFFFF', '#E3141F', 0.84), INK)],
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
