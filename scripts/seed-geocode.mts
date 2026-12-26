// pnpm seed:geocode [file.csv] [--upsert]
// Reads a places CSV, fills missing lat/lng, postal code, nearest MRT and walk minutes via
// OneMap (spec 11), writes the CSV back, and with --upsert writes the rows to Supabase.
//
// Needs in .env (never committed):
//   ONEMAP_EMAIL, ONEMAP_PASSWORD              free account: https://www.onemap.gov.sg/apidocs/register
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY    only for --upsert (server-side key: never in the app)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  geocode,
  mrtFor,
  onemapToken,
  parsePlacesCsv,
  PLACE_CSV_COLUMNS,
  placeToCsvRow,
  toCsv,
} from '../packages/shared/src/index.ts';

const root = path.resolve(import.meta.dirname, '..');
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch {
  // No .env: rely on the real environment.
}

const args = process.argv.slice(2);
const upsert = args.includes('--upsert');
const file = path.resolve(
  args.find((a) => !a.startsWith('--')) ?? path.join(root, 'supabase/seed/places.csv'),
);

const { rows, errors } = parsePlacesCsv(readFileSync(file, 'utf8'));
if (errors.length) {
  for (const e of errors) console.error(`line ${e.line}: ${e.message}`);
  process.exit(1);
}

const missing = rows.filter((r) => r.row.lat === null || r.row.lng === null);
let token: string | null = null;
if (missing.length) {
  const { ONEMAP_EMAIL, ONEMAP_PASSWORD } = process.env;
  if (!ONEMAP_EMAIL || !ONEMAP_PASSWORD) {
    console.error(
      `${missing.length} rows need coordinates. Set ONEMAP_EMAIL and ONEMAP_PASSWORD in .env.`,
    );
    process.exit(1);
  }
  token = await onemapToken(ONEMAP_EMAIL, ONEMAP_PASSWORD);
}

let geocoded = 0;
const failed: string[] = [];
for (const r of rows) {
  const p = r.row;
  if ((p.lat === null || p.lng === null) && token) {
    const hit = await geocode(p.postal_code ?? p.address, token);
    await new Promise((res) => setTimeout(res, 250)); // be polite: OneMap allows ~250 req/min
    if (!hit) {
      failed.push(`line ${r.line}: ${p.name} (${p.postal_code ?? p.address})`);
      continue;
    }
    Object.assign(p, { lat: hit.lat, lng: hit.lng, postal_code: p.postal_code ?? hit.postalCode });
    geocoded++;
  }
  if (p.lat !== null && p.lng !== null && (!p.nearest_mrt || p.walk_minutes === null)) {
    const m = mrtFor(p.lat, p.lng);
    if (m) Object.assign(p, { nearest_mrt: m.nearestMrt, walk_minutes: m.walkMinutes });
  }
}

writeFileSync(
  file,
  toCsv([[...PLACE_CSV_COLUMNS], ...rows.map((r) => placeToCsvRow({ ...r.row, id: r.id }))]),
);
console.log(
  `${rows.length} rows · ${geocoded} geocoded · ${failed.length} not found · wrote ${path.relative(root, file)}`,
);
for (const f of failed) console.log(`  not found: ${f}`);

if (upsert) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('--upsert needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
  }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const ready = rows.filter((r) => r.row.lat !== null && r.row.lng !== null);
  const { error } = await sb.from('places').upsert(
    ready.map((r) => ({ ...r.row, ...(r.id ? { id: r.id } : {}) })),
    { onConflict: 'slug' },
  );
  if (error) {
    console.error('upsert failed:', error.message);
    process.exit(1);
  }
  console.log(`upserted ${ready.length} places (matched by slug)`);
}
