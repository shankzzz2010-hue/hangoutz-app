#!/usr/bin/env node
/**
 * Builds the public Hangoutz website (ADR-041): a static single-page app for Cloudflare Pages,
 * connected to the real Supabase project. Unlike `pnpm preview:build`, it never runs in demo
 * mode: it stops if the Supabase values are missing or look like a secret key.
 *
 *   EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... node scripts/build-web.mjs [outDir]
 *
 * (Values can also come from .env.) Output defaults to dist-web/. What it does:
 * 1. Checks the environment: Supabase URL and public (anon / publishable) key present, the sign-in
 *    code length set (EXPO_PUBLIC_AUTH_CODE_LENGTH), and the
 *    key is not a service-role or secret key.
 * 2. Exports with web.output "single" (app.json is restored afterwards, even on failure): every
 *    route is served by index.html, so refreshes and direct links work once the host falls back
 *    to index.html for unknown paths (Cloudflare Pages does when there is no 404.html).
 * 3. Moves package assets out of assets/node_modules/ (Cloudflare Pages drops those folders).
 * 4. Writes `_headers` (security headers and caching: see web-headers.mjs).
 * 5. Scans the output for anything secret-looking and fails the build if it finds one.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { cacheHeaders, freshScripts, securityHeaders, siteHead } from './web-headers.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'dist-web'));
const appJsonPath = path.join(root, 'app.json');
const original = fs.readFileSync(appJsonPath, 'utf8');

/** .env values, for checks only: Expo reads .env itself during the export. */
function dotenv() {
  const f = path.join(root, '.env');
  if (!fs.existsSync(f)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(f, 'utf8')
      .split('\n')
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]),
  );
}
const env = { ...dotenv(), ...process.env };
const fail = (msg) => {
  console.error(`\nbuild-web: ${msg}\n`);
  process.exit(1);
};

const url = env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
if (!url || !key)
  fail(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY must be set. The public website never runs in demo mode; use `pnpm preview:build` for a demo.',
  );
if (!/^https:\/\/[a-z0-9.-]+$/i.test(url.replace(/\/$/, '')))
  fail('EXPO_PUBLIC_SUPABASE_URL must be the https project URL, e.g. https://abcd.supabase.co');
if (/^sb_secret_/.test(key))
  fail('EXPO_PUBLIC_SUPABASE_ANON_KEY is a secret key. Use the publishable (anon) key.');
if (key.split('.').length === 3) {
  let role = '';
  try {
    role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role;
  } catch {
    fail('EXPO_PUBLIC_SUPABASE_ANON_KEY is not a valid key.');
  }
  if (role !== 'anon')
    fail(`EXPO_PUBLIC_SUPABASE_ANON_KEY has role "${role}"; only the anon key may be public.`);
} else if (!/^sb_publishable_/.test(key)) {
  fail('EXPO_PUBLIC_SUPABASE_ANON_KEY must be the anon key or an sb_publishable_ key.');
}
// The code field must match the project's "Email OTP length", or nobody can sign in. Supabase
// projects differ (the live one sends 8 digits), so the build never guesses.
if (!/^(6|7|8|9|10)$/.test(env.EXPO_PUBLIC_AUTH_CODE_LENGTH ?? ''))
  fail(
    "EXPO_PUBLIC_AUTH_CODE_LENGTH must be set to the Supabase project's Email OTP length (6 to 10; 6 for the live project): Authentication -> Providers -> Email.",
  );
if (env.EXPO_PUBLIC_SHOW_DESIGN === '1')
  fail('EXPO_PUBLIC_SHOW_DESIGN must be off on the public website.');

fs.rmSync(out, { recursive: true, force: true });
try {
  const cfg = JSON.parse(original);
  cfg.expo.web.output = 'single';
  fs.writeFileSync(appJsonPath, JSON.stringify(cfg, null, 2) + '\n');
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out, '--clear'], {
    cwd: root,
    env: { ...process.env, CI: '1', NODE_ENV: 'production' },
    stdio: 'inherit',
  });
} finally {
  fs.writeFileSync(appJsonPath, original);
}

fs.rmSync(path.join(out, 'metadata.json'), { force: true });

// Cloudflare Pages leaves every `node_modules` folder out of a deploy, and Expo puts package
// assets (the Inter fonts, icons) under assets/node_modules/. Missing files then fall back to
// index.html, so fonts "load" as HTML and the browser rejects them. Move them to assets/vendor/
// and rewrite the references in the bundles.
const nm = path.join(out, 'assets', 'node_modules');
if (fs.existsSync(nm)) {
  fs.renameSync(nm, path.join(out, 'assets', 'vendor'));
  for (const f of fs.readdirSync(out, { recursive: true })) {
    const file = path.join(out, String(f));
    if (!fs.statSync(file).isFile() || !/\.(js|html|json|css)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes('/assets/node_modules/'))
      fs.writeFileSync(file, text.replaceAll('/assets/node_modules/', '/assets/vendor/'));
  }
}
const leftover = fs
  .readdirSync(out, { recursive: true })
  .map(String)
  .filter((f) => f.split(path.sep).includes('node_modules'));
if (leftover.length)
  fail(
    `Cloudflare Pages would drop these files (inside node_modules): ${leftover.slice(0, 5).join(', ')}`,
  );
// A 404.html would stop Cloudflare Pages falling back to index.html for app routes.
fs.rmSync(path.join(out, '404.html'), { force: true });

// What functions/_lib/preview.ts reads with: the same public address and key the app carries.
fs.writeFileSync(
  path.join(out, 'link-preview.json'),
  JSON.stringify({ url: url.replace(/\/$/, ''), key }),
);

const indexPath = path.join(out, 'index.html');
fs.writeFileSync(
  indexPath,
  siteHead(freshScripts(fs.readFileSync(indexPath, 'utf8')), 'https://hangoutz.pages.dev'),
);
fs.writeFileSync(
  path.join(out, '_headers'),
  `/*
${await securityHeaders(out, url)}

${cacheHeaders('_expo/static')}`,
);

// Nothing secret may ship. The anon key is public by design; these must never appear.
const files = fs
  .readdirSync(out, { recursive: true })
  .map((f) => path.join(out, String(f)))
  .filter((f) => fs.statSync(f).isFile() && /\.(js|html|json|map|txt)$/.test(f));
const secrets = [
  env.SUPABASE_SERVICE_ROLE_KEY,
  env.ONEMAP_PASSWORD,
  env.CLOUDFLARE_API_TOKEN,
].filter((s) => s && s.length > 8);
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  if (/sb_secret_[A-Za-z0-9_-]{10,}/.test(s)) fail(`${f} contains a Supabase secret key.`);
  for (const jwt of s.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g) ??
    []) {
    let role = '';
    try {
      role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role;
    } catch {}
    if (role && role !== 'anon') fail(`${f} contains a JWT with role "${role}".`);
  }
  // The demo backend and its sample people must never reach the live site (see backend/index.ts).
  if (s.includes('hangoutz.demo.v')) fail(`${f} contains the demo backend.`);
  for (const v of secrets) if (s.includes(v)) fail(`${f} contains a server-only secret.`);
  // The browser map key is public; any other Google key (the server's) must not be here.
  for (const k of s.match(/AIza[A-Za-z0-9_-]{35}/g) ?? [])
    if (k !== env.EXPO_PUBLIC_GOOGLE_MAPS_KEY) fail(`${f} contains an unexpected Google key.`);
}
if (!fs.readFileSync(path.join(out, 'index.html'), 'utf8').includes('<div id="root">'))
  fail('index.html has no app root.');

console.log(`website ready: ${out} (${files.length} text files scanned, no secrets found)`);
