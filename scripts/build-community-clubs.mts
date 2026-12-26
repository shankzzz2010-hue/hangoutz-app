/**
 * Builds the Community Club directory (ADR-040) from People's Association's "Community Clubs"
 * dataset on data.gov.sg (d_f706de1427279e61fe41e89e24d440fa, Singapore Open Data Licence v1.0).
 * Download the GeoJSON from data.gov.sg, then:
 *
 *   node scripts/build-community-clubs.mts path/to/CommunityClubs.geojson
 *
 * Writes packages/shared/src/communityClubs.ts (demo mode, tests) and
 * supabase/seed/community-clubs.sql (an idempotent upsert for any project, production included:
 * these are public facts, not samples). Each club is placed in the URA planning area its
 * coordinates fall in. Only name, address, coordinates and the official onePA link are kept.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { PLANNING_AREAS } from '../src/features/map/planningAreas.ts';

const src = process.argv[2];
if (!src) throw new Error('Pass the downloaded CommunityClubs.geojson file.');
const root = path.resolve(import.meta.dirname, '..');

type Ring = [number, number][];
const areas = PLANNING_AREAS.map((a) => ({
  name: a.name,
  rings: a.rings.map((s) => s.split(' ').map((p) => p.split(',').map(Number) as [number, number])),
}));
function inside(lng: number, lat: number, rings: Ring[]) {
  let hit = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i]!;
      const [xj, yj] = r[j]!;
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
  return hit;
}
/** The area containing the point, or the one with the nearest boundary point (coastal clubs). */
function areaOf(lat: number, lng: number): string {
  const hit = areas.find((a) => inside(lng, lat, a.rings));
  if (hit) return hit.name;
  let best = { name: '', d: Infinity };
  for (const a of areas)
    for (const r of a.rings)
      for (const [x, y] of r) {
        const d = (x - lng) ** 2 + (y - lat) ** 2;
        if (d < best.d) best = { name: a.name, d };
      }
  return best.name;
}

const field = (html: string, key: string) =>
  (html.match(new RegExp(`<th>${key}</th> <td>([^<]*)</td>`))?.[1] ?? '').trim();
const titleCase = (s: string) => s.replace(/\s+/g, ' ').trim();

type Feature = { properties: { Description: string }; geometry: { coordinates: number[] } };
const features = (JSON.parse(fs.readFileSync(src, 'utf8')) as { features: Feature[] }).features;

// Community Clubs only (not PAssion WaVe sea-sports clubs or other outlets), not ones the
// dataset says have closed, and one entry per onePA page (a club and its new building share one).
const kept = features.filter((f) => {
  const h = f.properties.Description;
  const n = field(h, 'NAME');
  return (
    field(h, 'DESCRIPTION') === 'CC' && /\bCC\b/.test(n) && !/\(Till /.test(n) && !/ c\/o /.test(n)
  );
});
const seenLinks = new Set(
  kept.map((f) => field(f.properties.Description, 'NAME')).filter((n) => !/\(U\/C\)/.test(n)),
);
const clubs = kept
  .filter((f) => {
    const n = field(f.properties.Description, 'NAME');
    // "Fengshan CC (U/C)" when "Fengshan CC" is also listed: keep the one entry.
    return !/\(U\/C\)/.test(n) || !seenLinks.has(n.replace(/\s*\(U\/C\)/, ''));
  })
  .map((f) => {
    const h = f.properties.Description;
    // "(U/C)", "(Pending U/C)" and "(Pending relocation)" describe 2021 building works; most have
    // finished since and we cannot tell which, so the name is kept without them.
    const name = titleCase(field(h, 'NAME').replace(/\s*\((?:Pend\w* [^)]*|U\/C)\)/, ''));
    const link = field(h, 'HYPERLINK');
    const [lng, lat] = f.geometry.coordinates as [number, number];
    const street = [field(h, 'ADDRESSBLOCKHOUSENUMBER'), field(h, 'ADDRESSSTREETNAME')]
      .filter(Boolean)
      .join(' ');
    const postal = field(h, 'ADDRESSPOSTALCODE');
    const slug = `cc-${(link.split('/').pop() || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;
    const hex = crypto.createHash('sha1').update(slug).digest('hex');
    return {
      id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`,
      slug,
      name,
      address: [street, field(h, 'ADDRESSBUILDINGNAME'), postal ? `Singapore ${postal}` : '']
        .filter(Boolean)
        .join(', '),
      postalCode: postal || null,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      planningArea: areaOf(lat, lng),
      // The dataset links to onepa.sg; the official site is www.onepa.gov.sg (same paths).
      websiteUrl: /^https:\/\/www\.onepa\.sg\//.test(link)
        ? link.replace('https://www.onepa.sg/', 'https://www.onepa.gov.sg/')
        : null,
    };
  })
  .filter((c) => c.name)
  .sort((a, b) => a.name.localeCompare(b.name));

if (new Set(clubs.map((c) => c.slug)).size !== clubs.length) throw new Error('duplicate slugs');

const ATTR =
  "From People's Association open data on data.gov.sg (Singapore Open Data Licence v1.0), last updated November 2021";
fs.writeFileSync(
  path.join(root, 'packages/shared/src/communityClubs.ts'),
  `// GENERATED by scripts/build-community-clubs.mts. Do not edit by hand.
/**
 * Every Community Club in People's Association's open dataset (ADR-040): real public facts
 * (name, address, location, official onePA page). No descriptions, logos or listings are
 * attached; those come only from the clubs themselves or our team.
 */
export const COMMUNITY_CLUBS_ATTRIBUTION = ${JSON.stringify(ATTR)};

export type CommunityClub = {
  id: string;
  slug: string;
  name: string;
  address: string;
  postalCode: string | null;
  lat: number;
  lng: number;
  /** URA planning area its location falls in. */
  planningArea: string;
  /** Its official onePA page. */
  websiteUrl: string | null;
};

export const COMMUNITY_CLUBS: CommunityClub[] = ${JSON.stringify(clubs, null, 2)};
`,
);
const q = (v: string | null) => (v === null ? 'null' : `'${v.replaceAll("'", "''")}'`);
fs.writeFileSync(
  path.join(root, 'supabase/seed/community-clubs.sql'),
  `-- GENERATED by scripts/build-community-clubs.mts. Do not edit by hand.
-- ${ATTR}.
-- Real public facts, safe for production: every Community Club as a published, unverified
-- organisation in its planning area, with its official onePA page. Re-running updates the
-- dataset fields and never touches descriptions, logos, members or verification.
insert into public.organisations (id, slug, name, kind, planning_area, area, address, postal_code,
                                  lat, lng, website_url, data_source, status)
values
${clubs
  .map(
    (c) =>
      `  (${q(c.id)}, ${q(c.slug)}, ${q(c.name)}, 'community_club', ${q(c.planningArea)}, ${q(c.planningArea)}, ${q(c.address)}, ${q(c.postalCode)}, ${c.lat}, ${c.lng}, ${q(c.websiteUrl)}, 'pa_open_data', 'published')`,
  )
  .join(',\n')}
on conflict (slug) do update set
  name = excluded.name, planning_area = excluded.planning_area, area = excluded.area,
  address = excluded.address, postal_code = excluded.postal_code, lat = excluded.lat,
  lng = excluded.lng, website_url = excluded.website_url, data_source = excluded.data_source;
`,
);
console.log(
  `wrote ${clubs.length} community clubs in ${new Set(clubs.map((c) => c.planningArea)).size} planning areas`,
);
