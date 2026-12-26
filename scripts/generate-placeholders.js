// Usage: node scripts/generate-placeholders.js assets/images/placeholders
// Renders abstract "night city" bokeh placeholders. Not real places: dev/showcase only.
const { chromium } = require('playwright');
const out = process.argv[2];
const scenes = {
  hawker: {
    bg: ['#1a1410', '#0b0908'],
    lights: ['255,170,90', '255,120,60', '227,20,31'],
    n: 70,
    streak: true,
  },
  cafe: {
    bg: ['#2a211b', '#120e0b'],
    lights: ['255,214,160', '255,190,120'],
    n: 45,
    streak: false,
  },
  street: {
    bg: ['#121318', '#060607'],
    lights: ['227,20,31', '255,90,97', '255,255,255'],
    n: 80,
    streak: true,
  },
  park: {
    bg: ['#141a16', '#080a09'],
    lights: ['200,220,180', '255,230,190', '227,20,31'],
    n: 40,
    streak: false,
  },
};
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 900, height: 1200 },
    deviceScaleFactor: 1,
  });
  for (const [name, s] of Object.entries(scenes)) {
    await page.setContent(`<canvas id=c width=900 height=1200></canvas>`);
    await page.evaluate((s) => {
      let seed = s.n * 7919;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const c = document.getElementById('c'),
        x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 1200);
      g.addColorStop(0, s.bg[0]);
      g.addColorStop(1, s.bg[1]);
      x.fillStyle = g;
      x.fillRect(0, 0, 900, 1200);
      if (s.streak)
        for (let i = 0; i < 26; i++) {
          const sx = r() * 900;
          x.fillStyle = `rgba(${s.lights[i % s.lights.length]},${0.04 + r() * 0.08})`;
          x.fillRect(sx, 200 + r() * 400, 2 + r() * 5, 300 + r() * 700);
        }
      x.filter = 'blur(18px)';
      for (let i = 0; i < s.n; i++) {
        const col = s.lights[Math.floor(r() * s.lights.length)];
        const rad = 14 + r() * 70;
        const cx = r() * 900;
        const cy = 150 + r() * 750;
        x.fillStyle = `rgba(${col},${0.15 + r() * 0.5})`;
        x.beginPath();
        x.arc(cx, cy, rad, 0, Math.PI * 2);
        x.fill();
      }
      x.filter = 'none';
      const img = x.getImageData(0, 0, 900, 1200);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (r() - 0.5) * 14;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      x.putImageData(img, 0, 0);
    }, s);
    await page.locator('#c').screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 78 });
  }
  await browser.close();
})();
