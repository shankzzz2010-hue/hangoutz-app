// GENERATED from packages/shared/src/aiplanner/areas.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * areas: what "in Bugis" means. Outlines come from areaData.ts (URA Master Plan 2019, data.gov.sg).
 * A name that is also an MRT station also covers the short walk around that station, because that is
 * what people mean: the planning area called Paya Lebar is an airbase, not the shops by the station.
 */
import { nearestStation } from '../geo.ts';
import { MRT_STATIONS } from '../mrtStations.ts';
import { PLANNING_AREAS, SUBZONES } from './areaData.ts';
import { distanceKm } from './time.ts';

type Pt = { lat: number; lng: number };
export type Outline = Pt[];

/** Outlines are simplified to about 30 m, so a place this close to the line still counts as in. */
export const EDGE_M = 100;
/** Straight-line reach of a station when its name is used as an area. */
export const STATION_AREA_M = 600;
/** Straight-line distance that is a short walk (about 10 to 12 minutes) for "near X". */
export const NEAR_M = 800;

export const plainPlace = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function decodeOutline(s: string): Outline {
  const out: Outline = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let r = 0;
    let shift = 0;
    let b: number;
    do {
      b = s.charCodeAt(i++) - 63;
      r |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return r & 1 ? ~(r >> 1) : r >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push({ lat: lat / 1e4, lng: lng / 1e4 });
  }
  return out;
}

/** Everyday names for one or more official areas. */
const GROUPS: Record<string, string[]> = {
  jurong: ['jurong east', 'jurong west'],
  'boon lay': ['boon lay place', 'jurong west central'],
  downtown: ['downtown core'],
  cbd: ['downtown core', 'outram', 'singapore river'],
  'marina bay': ['bayfront subzone', 'marina centre', 'downtown core', 'marina south'],
  city: ['downtown core', 'orchard', 'museum', 'rochor', 'singapore river', 'outram'],
  town: ['downtown core', 'orchard', 'museum', 'rochor', 'singapore river', 'outram'],
  // The URA's Central Area, and the HDB town that is Kallang with Whampoa and Balestier.
  'central area': ['downtown core', 'marina east', 'marina south', 'museum', 'newton', 'orchard', 'outram', 'river valley', 'rochor', 'singapore river', 'straits view'], // prettier-ignore
  'kallang whampoa': ['kallang', 'balestier'],
  whampoa: ['balestier', 'bendemeer'],
  'tiong bahru': ['tiong bahru', 'tiong bahru station', 'kampong tiong bahru'],
  'telok blangah': ['telok blangah drive', 'telok blangah rise', 'telok blangah way'],
  'pasir panjang': ['pasir panjang 1', 'pasir panjang 2'],
  'paya lebar': ['paya lebar east', 'paya lebar west', 'paya lebar north'],
  'kampong gelam': ['kampong glam'],
  'arab street': ['kampong glam'],
};
const REGIONS: Record<string, string> = {
  north: 'north region',
  south: 'central region',
  east: 'east region',
  west: 'west region',
  central: 'central region',
  'north-east': 'north-east region',
  northeast: 'north-east region',
};

const plan = new Map(PLANNING_AREAS.map((a) => [a[0]!, a]));
const sub = new Map(SUBZONES.map((a) => [a[0]!, a]));
const rowsFor = (name: string): ReadonlyArray<readonly string[]> => {
  const row = plan.get(name) ?? sub.get(name);
  return row ? [row] : [];
};

/** The rectangle round an outline, in degrees: most points are ruled out by it alone. */
const boxes = new WeakMap<Outline, [number, number, number, number]>();
function outside(p: Pt, ring: Outline, marginM: number): boolean {
  let b = boxes.get(ring);
  if (!b) {
    b = [90, -90, 180, -180];
    for (const q of ring) b = [Math.min(b[0], q.lat), Math.max(b[1], q.lat), Math.min(b[2], q.lng), Math.max(b[3], q.lng)]; // prettier-ignore
    boxes.set(ring, b);
  }
  // 100 km to a degree is a little short of the truth here, so the margin is never too small.
  const m = Math.max(0, marginM) / 100_000;
  return p.lat < b[0] - m || p.lat > b[1] + m || p.lng < b[2] - m || p.lng > b[3] + m;
}

const cache = new Map<string, Outline[]>();
/** Official outlines for a name, or [] when it is not an official or everyday area name. */
export function outlinesOf(name: string): Outline[] {
  const plain = plainPlace(name);
  const n = GROUPS[plain] ? plain : plain.replace(/\s+(area|estate|region|side)$/, '');
  const hit = cache.get(n);
  if (hit) return hit;
  const region = REGIONS[n];
  const rows = region
    ? PLANNING_AREAS.filter((a) => a[1] === region)
    : (GROUPS[n]?.flatMap(rowsFor) ?? rowsFor(n));
  const out = rows.flatMap((r) => r.slice(2).map(decodeOutline));
  cache.set(n, out);
  return out;
}

type Stop = { name: string; lat: number; lng: number };
const stops = new Map<string, Stop | null>();
export function stationNamed(name: string): Stop | null {
  const had = stops.get(name);
  if (had !== undefined) return had;
  const n = plainPlace(name)
    .replace(/\s+(mrt|lrt)(\s+station)?$/, '')
    .replace(/\s+station$/, '');
  const found = MRT_STATIONS.find((s) => plainPlace(s.name) === n) ?? null;
  // Names of areas repeat; what people type does not, so this never grows without end.
  if (stops.size < 2000) stops.set(name, found);
  return found;
}

/** "Bugis" is an area. "Bugis+" is a mall: no area is written with a plus. */
export const isAreaName = (name: string) =>
  !name.includes('+') &&
  (outlinesOf(name).length > 0 || !!stationNamed(name.replace(/\s+area$/i, '')));

const inRing = (p: Pt, ring: Outline) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng
    )
      inside = !inside;
  }
  return inside;
};

/** Metres from a point to an outline's nearest edge. */
function edgeMetres(p: Pt, ring: Outline): number {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110_574;
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = (ring[j]!.lng - p.lng) * kx;
    const ay = (ring[j]!.lat - p.lat) * ky;
    const dx = (ring[i]!.lng - p.lng) * kx - ax;
    const dy = (ring[i]!.lat - p.lat) * ky - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export const inOutlines = (p: Pt, outlines: Outline[], marginM = EDGE_M) =>
  outlines.some((r) => !outside(p, r, marginM) && (inRing(p, r) || edgeMetres(p, r) <= marginM));

/** Is this point in the named area (official outline, or the walk around the station of that name)? */
export function inArea(p: Pt, name: string, marginM = EDGE_M): boolean {
  if (inOutlines(p, outlinesOf(name), marginM)) return true;
  const st = stationNamed(name.replace(/\s+area$/i, ''));
  return !!st && distanceKm(st, p) * 1000 <= STATION_AREA_M + (marginM - EDGE_M);
}

/** The smallest rectangle round an area: what a map search is limited to. */
export type Box = { low: Pt; high: Pt };
/** Centre and reach of an area, for searching: the station of that name, else the outline's middle. */
export function areaSearch(
  name: string,
): { lat: number; lng: number; radiusM: number; box?: Box } | null {
  const pts = outlinesOf(name).flat();
  const st = stationNamed(name.replace(/\s+area$/i, ''));
  if (!pts.length) return st ? { lat: st.lat, lng: st.lng, radiusM: STATION_AREA_M } : null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const box = {
    low: { lat: Math.min(...lats), lng: Math.min(...lngs) },
    high: { lat: Math.max(...lats), lng: Math.max(...lngs) },
  };
  const mid = { lat: (box.low.lat + box.high.lat) / 2, lng: (box.low.lng + box.high.lng) / 2 };
  const reach = Math.max(...pts.map((p) => distanceKm(mid, p))) * 1000;
  return { ...mid, radiusM: Math.min(20_000, Math.max(STATION_AREA_M, Math.round(reach))), box };
}

// Streets --------------------------------------------------------------------------------------------

const ABBREV: Array<[RegExp, string]> = [
  [/\brd\b/g, 'road'],
  [/\bst\b/g, 'street'],
  [/\bave\b/g, 'avenue'],
  [/\bdr\b/g, 'drive'],
  [/\bcres\b/g, 'crescent'],
  [/\bctrl\b/g, 'central'],
  [/\bjln\b/g, 'jalan'],
  [/\blor\b/g, 'lorong'],
  [/\bbt\b/g, 'bukit'],
  [/\bupp\b/g, 'upper'],
  [/\bnth\b/g, 'north'],
  [/\bsth\b/g, 'south'],
];
export const plainAddress = (s: string) =>
  ABBREV.reduce(
    (t, [re, v]) => t.replace(re, v),
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim(),
  );

export const isStreetName = (name: string) =>
  /^(jalan|lorong)\s+\S+/.test(plainAddress(name)) ||
  /\S+\s+(road|street|avenue|lane|drive|quay|terrace|crescent|close|walk|link|boulevard|way)(\s+\d+)?$/.test(
    plainAddress(name),
  );

/** "Haji Ln" is on Haji Lane; "East Coast Road" is not on "Upper East Coast Road". */
export function onStreet(address: string | null, street: string): boolean {
  if (!address) return false;
  const a = ` ${plainAddress(address)} `;
  const s = plainAddress(street).replace(/\bln\b/g, 'lane');
  const i = a.replace(/\bln\b/g, 'lane').indexOf(` ${s} `);
  if (i < 0) return false;
  const before =
    a
      .replace(/\bln\b/g, 'lane')
      .slice(0, i)
      .split(' ')
      .at(-1) ?? '';
  if (/^(upper|lower|old|new|north|south|east|west)$/.test(before)) return false;
  const after = a.replace(/\bln\b/g, 'lane').slice(i + s.length + 2);
  // "Jurong East Street 1" is not "Jurong East Street 12"; a unit or postal code is fine.
  return !/^(east|west|north|south)\b/.test(after);
}

/** The station people mean by a town whose name is on none (ADR-115). */
const HUB: Readonly<Record<string, string>> = {
  'bukit merah': 'Redhill',
  'bukit timah': 'Beauty World',
  'central area': 'City Hall',
  'downtown core': 'City Hall',
  geylang: 'Aljunied',
  'jurong west': 'Boon Lay',
  'kallang/whampoa': 'Boon Keng',
  kallang: 'Kallang',
  museum: 'Bras Basah',
  rochor: 'Rochor',
  'singapore river': 'Clarke Quay',
  outram: 'Outram Park',
  changi: 'Changi Airport',
  'river valley': 'Great World',
  tanglin: 'Napier',
};
/**
 * Where a town is measured from: its own MRT station, where its people and places are. The average of
 * its outline is not the town: that put Tampines at Expo and Ang Mo Kio at Lentor. Somewhere with no
 * station keeps the middle of its outline.
 */
export function areaCentre(name: string): Pt | null {
  const key = name.trim().toLowerCase();
  const hub = (HUB[key] ?? key).toLowerCase();
  const station = MRT_STATIONS.find((s) => s.name.toLowerCase() === hub);
  if (station) return { lat: station.lat, lng: station.lng };
  const pts = outlinesOf(name).flat();
  if (!pts.length) return null;
  return {
    lat: pts.reduce((n, p) => n + p.lat, 0) / pts.length,
    lng: pts.reduce((n, p) => n + p.lng, 0) / pts.length,
  };
}

/**
 * A fair place to meet: the interchange where the person with the longest trip has the shortest one.
 * Built from the approximate areas people chose to share, never from an address or a live location.
 */
export function fairMeetingPoint(
  areas: ReadonlyArray<{ area: string; people: number }>,
): { name: string; lat: number; lng: number } | null {
  const from = areas.flatMap((a) => {
    const c = areaCentre(a.area);
    return c ? [{ ...c, people: a.people }] : [];
  });
  if (from.reduce((n, f) => n + f.people, 0) < 2) return null;
  const hubs = MRT_STATIONS.filter((s) => s.lines.length > 1);
  const cost = (s: Pt) => {
    const d = from.map((f) => distanceKm(f, s));
    const total = from.reduce((n, f, i) => n + d[i]! * f.people, 0);
    return Math.max(...d) + total / from.reduce((n, f) => n + f.people, 0) / 4;
  };
  const best = [...hubs].sort((x, y) => cost(x) - cost(y))[0];
  return best ? { name: best.name, lat: best.lat, lng: best.lng } : null;
}

/**
 * "Which part of Singapore?": the 24 HDB towns and 3 estates, by HDB's own names (founder,
 * 2026-12-31). Planning areas such as Orchard or Novena are not towns: they are in HOME_AREAS below,
 * which only says which area a pin is in.
 */
export const TOWNS = [
  'Ang Mo Kio',
  'Bedok',
  'Bishan',
  'Bukit Batok',
  'Bukit Merah',
  'Bukit Panjang',
  'Bukit Timah',
  'Central Area',
  'Choa Chu Kang',
  'Clementi',
  'Geylang',
  'Hougang',
  'Jurong East',
  'Jurong West',
  'Kallang/Whampoa',
  'Marine Parade',
  'Pasir Ris',
  'Punggol',
  'Queenstown',
  'Sembawang',
  'Sengkang',
  'Serangoon',
  'Tampines',
  'Tengah',
  'Toa Payoh',
  'Woodlands',
  'Yishun',
] as const;

/** Planning areas people live in, spelled as in the planning_areas table. */
export const HOME_AREAS = [
  'Ang Mo Kio',
  'Bedok',
  'Bishan',
  'Bukit Batok',
  'Bukit Merah',
  'Bukit Panjang',
  'Bukit Timah',
  'Changi',
  'Choa Chu Kang',
  'Clementi',
  'Downtown Core',
  'Geylang',
  'Hougang',
  'Jurong East',
  'Jurong West',
  'Kallang',
  'Marine Parade',
  'Newton',
  'Novena',
  'Orchard',
  'Outram',
  'Pasir Ris',
  'Punggol',
  'Queenstown',
  'River Valley',
  'Rochor',
  'Sembawang',
  'Sengkang',
  'Serangoon',
  'Tampines',
  'Tanglin',
  'Tengah',
  'Toa Payoh',
  'Woodlands',
  'Yishun',
] as const;

/**
 * Where it is, in words. The open data leaves some addresses blank or writes only "Singapore": then
 * the nearest station and the area, which the pin does tell us, and never an address it does not.
 * For showing only: what proves a place is on a street or in a mall reads the address itself.
 */
export function whereabouts(address: string | null, area: string | null, at: Pt): string {
  const said = address?.trim() ?? '';
  const bare = /^(?:singapore)?[\s,]*(\d{6})?$/i.exec(said);
  if (!bare) return said;
  const s = nearestStation(at, MRT_STATIONS);
  const near = s && s.walkMinutes <= 20 ? `Near ${s.station.name} MRT` : null;
  const place = area ?? (near ? null : (HOME_AREAS.find((n) => inArea(at, n, 0)) ?? null));
  const words = [near, place, bare[1] ? `Singapore ${bare[1]}` : null].filter(Boolean).join(', ');
  return words || (s ? `Closest station: ${s.station.name} MRT` : 'Singapore');
}

/** The same for a planner's place. Google's own address is shown as it is: its pin is not ours to test. */
export const whereSaid = (c: Pt & { address: string | null; provider: string }): string | null =>
  c.provider === 'google_places' ? c.address : whereabouts(c.address, null, c);
