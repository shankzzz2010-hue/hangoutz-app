/**
 * Security headers for Cloudflare Pages (`_headers`), shared by the website (build-web.mjs) and
 * the demo. For the demo: `node scripts/web-headers.mjs dist-demo` after `pnpm preview:build`
 * (the preview build itself refuses files starting with "_", which the artifact host drops).
 *
 * The preview build pins its <base> to the page's own folder and resets the URL to "/", because
 * the artifact host serves it from a sub-path. The demo is served from the site root, so here the
 * base is pinned to "/" and the URL is left alone: shared links (/listing/<id>, /p/<code>) and
 * reloads open the right screen instead of a blank page.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** 'sha256-...' for an inline script, so that exact script may run and no other. */
const hash = (js) => `'sha256-${createHash('sha256').update(js).digest('base64')}'`;

/**
 * Content Security Policy: only the addresses the app uses. Inline scripts are allowed by hash only:
 * the ones in index.html and the two in the Leaflet map page (an iframe that inherits this policy).
 * Inline styles must stay allowed: React Native Web and both maps set them.
 */
async function contentSecurityPolicy(indexHtml, supabaseUrl, pictures = '') {
  const { LEAFLET_JS } = await import('../src/features/map/leafletSource.ts');
  const { MAP_JS } = await import('../src/features/map/mapScript.ts');
  const inline = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    (m) => m[1],
  );
  const db = supabaseUrl ? new URL(supabaseUrl).origin : '';
  const dbLive = db.replace('https://', 'wss://');
  const gsi = 'https://accounts.google.com/gsi/';
  const rules = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      ...[...inline, LEAFLET_JS, MAP_JS].map(hash),
      `${gsi}client`,
      'https://maps.googleapis.com',
      'https://maps.gstatic.com',
    ],
    'style-src': ["'self'", "'unsafe-inline'", `${gsi}style`, 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': [
      "'self'",
      'data:',
      'blob:',
      db,
      pictures,
      'https://www.onemap.gov.sg',
      'https://*.googleapis.com',
      'https://*.gstatic.com',
      'https://*.ggpht.com',
      'https://*.googleusercontent.com',
      // Film posters, shown from the listing they are on.
      'https://www.showfind.app',
      // Freely licensed place photos, linked from Wikimedia Commons (ADR-091).
      'https://thumb.wikimedia.org',
      'https://upload.wikimedia.org',
    ],
    // blob: and data: are the photo a person just picked, read before it is uploaded.
    'connect-src': [
      "'self'",
      'blob:',
      'data:',
      db,
      dbLive,
      'https://www.onemap.gov.sg',
      'https://maps.googleapis.com',
      'https://maps.gstatic.com',
      // The official forecast (NEA through data.gov.sg): a date-free, person-free request.
      'https://api-open.data.gov.sg',
      gsi,
    ],
    // Google's map, and official sites in the site sheet, sandboxed so none can move this page.
    'frame-src': ["'self'", 'https:'],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'"],
  };
  return Object.entries(rules)
    .map(([k, v]) => `${k} ${v.filter(Boolean).join(' ')}`)
    .join('; ');
}

/** The `_headers` lines for every page of the built site in `out`. `pictures`: where photos come from when the site has no database of its own (the demo). */
export async function securityHeaders(out, supabaseUrl, pictures) {
  const csp = await contentSecurityPolicy(
    fs.readFileSync(path.join(out, 'index.html'), 'utf8'),
    supabaseUrl,
    pictures,
  );
  const line = `  Content-Security-Policy: ${csp}`;
  // Cloudflare Pages ignores header lines over 2,000 characters.
  if (line.length > 2000) throw new Error(`The security policy is too long (${line.length}).`);
  return `${line}\n${SECURITY_HEADERS}`;
}

/**
 * Caching, for the folder that holds the scripts. While a deploy spreads, Cloudflare can answer for a
 * script it does not have yet with index.html and these same headers, so nothing may be kept for long
 * unchecked: "immutable" would leave that browser with a blank app for a year.
 */
export const cacheHeaders = (scripts) => `/${scripts}/*
  Cache-Control: public, max-age=0, must-revalidate

/assets/*
  Cache-Control: public, max-age=86400

/index.html
  Cache-Control: no-cache
`;

/** A new address for the first scripts, for browsers that kept a wrong copy under the old rule. */
export const freshScripts = (html) => html.replace(/(<script src="[^"?]+\.js)"/g, '$1?v=2"');

const SECURITY_HEADERS = `  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), payment=(), geolocation=(self)
  Strict-Transport-Security: max-age=31536000`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out || !fs.existsSync(path.join(out, 'index.html')))
    throw new Error('Usage: node scripts/web-headers.mjs <built folder with index.html>');
  // The demo never talks to the database, but its places carry their real public photos.
  const demoPictures = new URL(
    JSON.parse(
      fs.readFileSync(
        path.resolve(import.meta.dirname, '../src/lib/backend/demoContent.json'),
        'utf8',
      ),
    ).storageUrl,
  ).origin;
  const indexPath = path.join(out, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  const pinned = html.replace(
    /<script>\(function\(\)\{var b=document\.createElement\("base"\);[^<]*<\/script>/,
    '<script>window.__KAKI_BASE=location.origin+"/";</script><base href="/">',
  );
  if (pinned === html) throw new Error('index.html has no preview <base> script to pin');
  fs.writeFileSync(indexPath, siteHead(freshScripts(pinned), 'https://demo.hangoutz.pages.dev'));
  fs.writeFileSync(
    path.join(out, '_headers'),
    `/*\n${await securityHeaders(out, undefined, demoPictures)}\n\n${cacheHeaders('xpo/static')}`,
  );
  console.log(`wrote ${path.join(out, '_headers')}`);
}

/**
 * What a search result, or a link to the site itself, shows: a real title, a line and a picture.
 * Places, events and plans put their own over these (functions/_lib/preview.ts).
 */
export function siteHead(html, origin = '') {
  const title = 'Hangoutz: things to do in Singapore, with your friends';
  const line =
    'Find what is on, the places worth going, and what your friends would say yes to. Describe your day and get a real plan.';
  const tags = [
    `<meta name="description" content="${line}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Hangoutz">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${line}">`,
    ...(origin ? [`<meta property="og:url" content="${origin}/">`] : []),
    `<meta property="og:image" content="${origin}/og-link.png">`,
    '<meta name="twitter:card" content="summary_large_image">',
    // Proves to Google that the site is ours (Search Console, shankzzz2010). Taking it out undoes that.
    '<meta name="google-site-verification" content="pSXxTJaJx1ZSenWWkYsx4CqbmFVNKt6iJ9X0_fOQSB8">',
  ].join('');
  // Shown at once, and behind the app, which draws over it once it has something to draw: a slow first
  // visit is never a blank white page. Outside #root, or React clears it before its first page is
  // here. No script, so the security policy stays as it is.
  const wait =
    '<div aria-hidden="true" style="position:fixed;inset:0;z-index:-1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#FDEBEB;font-family:system-ui,sans-serif;text-align:center">' +
    '<div style="font-size:36px;font-weight:800;letter-spacing:-1px;color:#A50D16">Hangoutz</div>' +
    '<div style="font-size:15px;color:#5E4A4A">Opening…</div>' +
    '<style>@keyframes late{to{opacity:1}}</style>' +
    '<div style="font-size:13px;color:#5E4A4A;opacity:0;animation:late .3s 9s forwards">Hangoutz was just updated. This can take a minute.</div></div>';
  // For a minute or two after a release Cloudflare can hang on the new scripts, or answer with the wrong
  // thing, and the app would wait for ever. So it asks again: soon when a script fails, after 20 seconds
  // when nothing has been drawn. Three times at most in five minutes, then it lets a slow line finish.
  const again =
    "(function(){var k='hangoutz.start',n=[];try{n=JSON.parse(sessionStorage.getItem(k)||'[]').filter(function(t){return Date.now()-t<3e5})}catch(e){}" +
    "var done=false;function go(){var r=document.getElementById('root');if(done||n.length>2||(r&&r.firstChild))return;done=true;try{sessionStorage.setItem(k,JSON.stringify(n.concat(Date.now())))}catch(e){return}location.reload()}" +
    "addEventListener('error',function(e){if(e.target&&e.target.tagName==='SCRIPT')setTimeout(go,4000)},true);setTimeout(go,2e4)})();";
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace('<div id="root"></div>', () => `<div id="root"></div>${wait}`)
    .replace('<head>', () => `<head><script>${again}</script>`)
    .replace('</head>', () => `${tags}</head>`);
}
