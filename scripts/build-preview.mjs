#!/usr/bin/env node
/**
 * Builds a static, single-page demo of the web app into a folder, ready to host on any static
 * file host (we use it for the shareable preview). It always runs in demo mode: Supabase
 * variables are stripped from the build environment, so the preview can never point at a real
 * database or leak a key.
 *
 *   node scripts/build-preview.mjs [outDir]      (default: dist-preview/)
 *
 * What it does, and why:
 * 1. Exports with web.output "single" (app.json is restored afterwards, even on failure).
 * 2. Rewrites absolute "/_expo" and "/assets" URLs to relative ones and pins a <base> at load,
 *    so the app works when served from a sub-path.
 * 3. Renames "_expo" to "xpo" and drops leading underscores and square brackets from chunk
 *    names ("[id]-…js"): some static hosts refuse those characters in paths.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'dist-preview'));
const appJsonPath = path.join(root, 'app.json');
const original = fs.readFileSync(appJsonPath, 'utf8');

const env = {
  ...process.env,
  CI: '1',
  EXPO_OFFLINE: '1',
  EXPO_PUBLIC_MAP_TILES: process.env.EXPO_PUBLIC_MAP_TILES ?? 'off',
};
for (const k of Object.keys(env)) if (k.startsWith('EXPO_PUBLIC_SUPABASE')) delete env[k];

fs.rmSync(out, { recursive: true, force: true });
try {
  const cfg = JSON.parse(original);
  cfg.expo.web.output = 'single';
  fs.writeFileSync(appJsonPath, JSON.stringify(cfg, null, 2) + '\n');
  // .env is read by Expo itself; refuse to build a preview while one sets Supabase values.
  const dotenv = path.join(root, '.env');
  if (
    fs.existsSync(dotenv) &&
    /EXPO_PUBLIC_SUPABASE_URL\s*=\s*\S/.test(fs.readFileSync(dotenv, 'utf8'))
  )
    throw new Error('.env sets Supabase values; the preview must be demo-only. Move .env aside.');
  execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out, '--clear'], {
    cwd: root,
    env,
    stdio: 'inherit',
  });
} finally {
  fs.writeFileSync(appJsonPath, original);
}

const files = (dir) =>
  fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f)));
fs.rmSync(path.join(out, 'metadata.json'), { force: true });
const jsDir = () =>
  ['_expo', 'xpo'].map((d) => path.join(out, d, 'static/js/web')).filter((d) => fs.existsSync(d));
const texts = () => [
  path.join(out, 'index.html'),
  ...jsDir().flatMap((d) => files(d).filter((f) => f.endsWith('.js'))),
];
const edit = (f, fn) => fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8')));

for (const t of texts())
  edit(t, (s) =>
    s
      .replace(/(["'])\/(_expo|assets)\//g, '$1./$2/')
      .replace('href="/favicon.ico"', 'href="./favicon.ico"'),
  );
// Pin asset URLs to the folder the page was served from, then show the router a root URL:
// hosted under a sub-path (".../app/index.html") it would otherwise match no screen.
const inject =
  '<script>(function(){var b=document.createElement("base");b.href=window.__KAKI_BASE=new URL(".",location.href).href;document.head.prepend(b);if(location.pathname!=="/")history.replaceState(null,"","/"+location.search);})();</script>';
edit(path.join(out, 'index.html'), (s) => s.replace('<head>', '<head>' + inject));
for (const t of texts().slice(1))
  edit(t, (s) => s.replace(/(":)"\.\/_expo\//g, '$1window.__KAKI_BASE+"_expo/'));

fs.renameSync(path.join(out, '_expo'), path.join(out, 'xpo'));
const web = path.join(out, 'xpo/static/js/web');
const renames = {};
for (const f of fs.readdirSync(web))
  if (/^_|[[\]]/.test(f)) {
    renames[f] = f.replace(/^_+/, '').replace(/[[\]]/g, '');
    fs.renameSync(path.join(web, f), path.join(web, renames[f]));
  }
for (const t of texts())
  edit(t, (s) => {
    let r = s.replaceAll('_expo/static/js/web/', 'xpo/static/js/web/');
    for (const [a, b] of Object.entries(renames))
      r = r.replaceAll('xpo/static/js/web/' + a, 'xpo/static/js/web/' + b);
    return r;
  });

// Cloudflare Pages (where the demo is hosted) leaves out every node_modules folder, and Expo puts
// package assets (the Inter fonts, icons) under assets/node_modules/: move them, as build-web does.
const nm = path.join(out, 'assets', 'node_modules');
if (fs.existsSync(nm)) {
  fs.renameSync(nm, path.join(out, 'assets', 'vendor'));
  for (const t of texts()) edit(t, (s) => s.replaceAll('assets/node_modules/', 'assets/vendor/'));
}

const all = files(out).filter((f) => fs.statSync(f).isFile());
const bad = all.filter((f) =>
  path
    .relative(out, f)
    .split(path.sep)
    .some((seg) => /^[_.]|[[\]]/.test(seg) || seg === 'node_modules'),
);
if (bad.length) throw new Error('paths a static host may refuse: ' + bad.join(', '));
console.log(`preview ready: ${out} (${all.length} files)`);
