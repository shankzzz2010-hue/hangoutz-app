#!/usr/bin/env node
/**
 * Builds supabase/seed/mrt_stations.csv.
 *
 * Coordinates: LTA "MRT Station Exit" dataset (data.gov.sg, Singapore Open Data Licence),
 * kept at supabase/seed/source/lta-mrt-station-exits.geojson. A station's position is the
 * mean of its exits, which lands on the station box and is what "walk from the MRT" means.
 *
 * Codes and lines: the table below. Every name must match an LTA station name exactly, or
 * this script fails, so a typo can never silently drop a station.
 *
 * Refresh: download the dataset again (see supabase/seed/README.md), then `pnpm seed:mrt`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** [line prefix, [[number, name], ...]] in line order. Names are LTA names without "MRT STATION". */
const LINES = {
  EW: [
    [1, 'Pasir Ris'],
    [2, 'Tampines'],
    [3, 'Simei'],
    [4, 'Tanah Merah'],
    [5, 'Bedok'],
    [6, 'Kembangan'],
    [7, 'Eunos'],
    [8, 'Paya Lebar'],
    [9, 'Aljunied'],
    [10, 'Kallang'],
    [11, 'Lavender'],
    [12, 'Bugis'],
    [13, 'City Hall'],
    [14, 'Raffles Place'],
    [15, 'Tanjong Pagar'],
    [16, 'Outram Park'],
    [17, 'Tiong Bahru'],
    [18, 'Redhill'],
    [19, 'Queenstown'],
    [20, 'Commonwealth'],
    [21, 'Buona Vista'],
    [22, 'Dover'],
    [23, 'Clementi'],
    [24, 'Jurong East'],
    [25, 'Chinese Garden'],
    [26, 'Lakeside'],
    [27, 'Boon Lay'],
    [28, 'Pioneer'],
    [29, 'Joo Koon'],
    [30, 'Gul Circle'],
    [31, 'Tuas Crescent'],
    [32, 'Tuas West Road'],
    [33, 'Tuas Link'],
  ],
  CG: [
    [1, 'Expo'],
    [2, 'Changi Airport'],
  ],
  NS: [
    [1, 'Jurong East'],
    [2, 'Bukit Batok'],
    [3, 'Bukit Gombak'],
    [4, 'Choa Chu Kang'],
    [5, 'Yew Tee'],
    [7, 'Kranji'],
    [8, 'Marsiling'],
    [9, 'Woodlands'],
    [10, 'Admiralty'],
    [11, 'Sembawang'],
    [12, 'Canberra'],
    [13, 'Yishun'],
    [14, 'Khatib'],
    [15, 'Yio Chu Kang'],
    [16, 'Ang Mo Kio'],
    [17, 'Bishan'],
    [18, 'Braddell'],
    [19, 'Toa Payoh'],
    [20, 'Novena'],
    [21, 'Newton'],
    [22, 'Orchard'],
    [23, 'Somerset'],
    [24, 'Dhoby Ghaut'],
    [25, 'City Hall'],
    [26, 'Raffles Place'],
    [27, 'Marina Bay'],
    [28, 'Marina South Pier'],
  ],
  NE: [
    [1, 'HarbourFront'],
    [3, 'Outram Park'],
    [4, 'Chinatown'],
    [5, 'Clarke Quay'],
    [6, 'Dhoby Ghaut'],
    [7, 'Little India'],
    [8, 'Farrer Park'],
    [9, 'Boon Keng'],
    [10, 'Potong Pasir'],
    [11, 'Woodleigh'],
    [12, 'Serangoon'],
    [13, 'Kovan'],
    [14, 'Hougang'],
    [15, 'Buangkok'],
    [16, 'Sengkang'],
    [17, 'Punggol'],
    [18, 'Punggol Coast'],
  ],
  CC: [
    [1, 'Dhoby Ghaut'],
    [2, 'Bras Basah'],
    [3, 'Esplanade'],
    [4, 'Promenade'],
    [5, 'Nicoll Highway'],
    [6, 'Stadium'],
    [7, 'Mountbatten'],
    [8, 'Dakota'],
    [9, 'Paya Lebar'],
    [10, 'MacPherson'],
    [11, 'Tai Seng'],
    [12, 'Bartley'],
    [13, 'Serangoon'],
    [14, 'Lorong Chuan'],
    [15, 'Bishan'],
    [16, 'Marymount'],
    [17, 'Caldecott'],
    [19, 'Botanic Gardens'],
    [20, 'Farrer Road'],
    [21, 'Holland Village'],
    [22, 'Buona Vista'],
    [23, 'one-north'],
    [24, 'Kent Ridge'],
    [25, 'Haw Par Villa'],
    [26, 'Pasir Panjang'],
    [27, 'Labrador Park'],
    [28, 'Telok Blangah'],
    [29, 'HarbourFront'],
    [30, 'Keppel'],
    [31, 'Cantonment'],
    [32, 'Prince Edward Road'],
  ],
  CE: [
    [1, 'Bayfront'],
    [2, 'Marina Bay'],
  ],
  DT: [
    [1, 'Bukit Panjang'],
    [2, 'Cashew'],
    [3, 'Hillview'],
    [4, 'Hume'],
    [5, 'Beauty World'],
    [6, 'King Albert Park'],
    [7, 'Sixth Avenue'],
    [8, 'Tan Kah Kee'],
    [9, 'Botanic Gardens'],
    [10, 'Stevens'],
    [11, 'Newton'],
    [12, 'Little India'],
    [13, 'Rochor'],
    [14, 'Bugis'],
    [15, 'Promenade'],
    [16, 'Bayfront'],
    [17, 'Downtown'],
    [18, 'Telok Ayer'],
    [19, 'Chinatown'],
    [20, 'Fort Canning'],
    [21, 'Bencoolen'],
    [22, 'Jalan Besar'],
    [23, 'Bendemeer'],
    [24, 'Geylang Bahru'],
    [25, 'Mattar'],
    [26, 'MacPherson'],
    [27, 'Ubi'],
    [28, 'Kaki Bukit'],
    [29, 'Bedok North'],
    [30, 'Bedok Reservoir'],
    [31, 'Tampines West'],
    [32, 'Tampines'],
    [33, 'Tampines East'],
    [34, 'Upper Changi'],
    [35, 'Expo'],
  ],
  TE: [
    [1, 'Woodlands North'],
    [2, 'Woodlands'],
    [3, 'Woodlands South'],
    [4, 'Springleaf'],
    [5, 'Lentor'],
    [6, 'Mayflower'],
    [7, 'Bright Hill'],
    [8, 'Upper Thomson'],
    [9, 'Caldecott'],
    [11, 'Stevens'],
    [12, 'Napier'],
    [13, 'Orchard Boulevard'],
    [14, 'Orchard'],
    [15, 'Great World'],
    [16, 'Havelock'],
    [17, 'Outram Park'],
    [18, 'Maxwell'],
    [19, 'Shenton Way'],
    [20, 'Marina Bay'],
    [21, 'Marina South'],
    [22, 'Gardens by the Bay'],
    [23, 'Tanjong Rhu'],
    [24, 'Katong Park'],
    [25, 'Tanjong Katong'],
    [26, 'Marine Parade'],
    [27, 'Marine Terrace'],
    [28, 'Siglap'],
    [29, 'Bayshore'],
  ],
};
/** CG and CE are branches; store them under their parent line for filtering. */
const LINE_GROUP = { CG: 'EW', CE: 'CC' };
/** Primary code preference: the line that best describes the station in the West-first app. */
const PRIMARY_ORDER = ['EW', 'NS', 'CC', 'DT', 'TE', 'NE', 'CG', 'CE'];

const geo = JSON.parse(
  readFileSync(join(root, 'supabase/seed/source/lta-mrt-station-exits.geojson'), 'utf8'),
);
const exits = new Map();
for (const f of geo.features) {
  const key = String(f.properties.STATION_NA)
    .replace(/ MRT STATION$/, '')
    .toUpperCase();
  const [lng, lat] = f.geometry.coordinates;
  if (!exits.has(key)) exits.set(key, []);
  exits.get(key).push([lat, lng]);
}

const stations = new Map(); // name -> { codes: [], lines: Set }
for (const [prefix, list] of Object.entries(LINES)) {
  for (const [n, name] of list) {
    if (!stations.has(name)) stations.set(name, { codes: [], lines: new Set() });
    const s = stations.get(name);
    s.codes.push(`${prefix}${n}`);
    s.lines.add(LINE_GROUP[prefix] ?? prefix);
  }
}

const missing = [...stations.keys()].filter((name) => !exits.has(name.toUpperCase()));
if (missing.length) {
  console.error(`No LTA exit data for: ${missing.join(', ')}`);
  process.exit(1);
}

const rank = (code) => PRIMARY_ORDER.indexOf(code.replace(/\d+$/, ''));
const rows = [...stations.entries()]
  .map(([name, s]) => {
    const pts = exits.get(name.toUpperCase());
    const lat = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const lng = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const codes = [...s.codes].sort((a, b) => rank(a) - rank(b));
    return { code: codes[0], name, lines: [...s.lines], allCodes: codes, lat, lng };
  })
  .sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));

const csv = [
  'code,name,lines,all_codes,lat,lng',
  ...rows.map(
    (r) =>
      `${r.code},"${r.name}","{${r.lines.join(',')}}","{${r.allCodes.join(',')}}",${r.lat.toFixed(6)},${r.lng.toFixed(6)}`,
  ),
].join('\n');
writeFileSync(join(root, 'supabase/seed/mrt_stations.csv'), csv + '\n');

// The app and scoring need stations offline (nearest-MRT labels, demo mode, geocode script).
const ts = `// Generated by scripts/build-mrt-seed.mjs from LTA data. Do not edit by hand.
import type { MrtStation } from './types.ts';

export const MRT_STATIONS: readonly MrtStation[] = ${JSON.stringify(
  rows.map((r) => ({
    code: r.code,
    name: r.name,
    lines: r.lines,
    lat: Number(r.lat.toFixed(6)),
    lng: Number(r.lng.toFixed(6)),
  })),
  null,
  1,
)};
`;
writeFileSync(join(root, 'packages/shared/src/mrtStations.ts'), ts);
console.log(`Wrote ${rows.length} stations (${exits.size} in LTA data).`);
