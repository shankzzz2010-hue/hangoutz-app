/**
 * Snapshots the real, public content (published places and listings) into
 * src/lib/backend/demoContent.json, so the demo can show it with its photos and no database.
 *
 *   SUPABASE_URL=https://<project>.supabase.co SUPABASE_ANON_KEY=<anon key> \
 *     node scripts/build-demo-content.mts
 *
 * It reads through the public Data API with the anon key (public by design), selecting exactly
 * the columns the app selects, so nothing private can end up in the file: who submitted a
 * listing, reports and anything about people are never granted to anon. Photos stay where they
 * are (public storage buckets); the file keeps their paths. Re-run it when the content changes.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_ANON_KEY (the public anon key).');
if (/service_role/.test(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString()))
  throw new Error('That is the service-role key. Use the anon key.');

// The same column lists the app uses (src/lib/backend), read from source so they cannot drift.
const src = (f: string) => fs.readFileSync(path.join(root, 'src/lib/backend', f), 'utf8');
const placeColumns = /const PLACE_COLUMNS =\s*'([^']+)'/.exec(src('supabase.ts'))?.[1];
const rows = src('listingRows.ts');
const fields = /const FIELDS = \[([\s\S]*?)\]/.exec(rows)?.[1]?.match(/'[a-z_]+'/g);
const embeds = /LISTING_COLUMNS = `\$\{FIELDS\.join\(', '\)\}(, [^`]+)`/.exec(rows)?.[1];
if (!placeColumns || !fields || !embeds) throw new Error('Could not read the column lists.');
const listingColumns = fields.map((f) => f.slice(1, -1)).join(', ') + embeds;

async function get(table: string, query: string) {
  const res = await fetch(`${url}/rest/v1/${table}?${query}`, {
    headers: { apikey: key!, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`${table}: ${res.status} ${await res.text()}`);
  return (await res.json()) as Record<string, unknown>[];
}

const places = await get(
  'places',
  `select=${encodeURIComponent(placeColumns)}&status=eq.active&order=name`,
);
// The same statuses the app lists (published and cancelled). The demo has none of the real
// organisations, so organisation links are dropped: the card falls back to the organiser's name,
// and nothing links to an organisation page the demo cannot show.
const listings = (
  await get(
    'opportunities',
    `select=${encodeURIComponent(listingColumns)}&status=in.(published,cancelled)&audience=eq.public&is_sample=eq.false&order=title`,
  )
)
  .filter((l) => !String(l.title).startsWith('SAMPLE'))
  .map((l) => ({ ...l, organisation_id: null, organisation: null }));

const out = path.join(root, 'src/lib/backend/demoContent.json');
fs.writeFileSync(
  out,
  JSON.stringify({
    snapshotDate: new Date().toISOString().slice(0, 10),
    // Public storage only: photos are read from the public buckets, never through the database.
    storageUrl: `${url}/storage/v1/object/public`,
    places,
    listings,
  }) + '\n',
);
console.log(`${places.length} places, ${listings.length} listings -> ${path.relative(root, out)}`);
