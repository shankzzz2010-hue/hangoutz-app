// GENERATED from packages/shared/src/aiplanner/resolve.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * resolve: named places -> entities with coordinates. A mall becomes a container (its directory
 * record: street address, postal code, proven tenants), not just a point. Other names go to a
 * geocoder (OneMap through the edge function, or a recorded fixture in tests).
 */
import {
  areaSearch,
  inArea,
  isAreaName,
  onStreet,
  plainAddress,
  STATION_AREA_M,
  stationNamed,
  type Box,
} from './areas.ts';
import { MALLS } from './mallData.ts';
import { distanceKm } from './time.ts';
import { phraseIn } from './what.ts';
import type { Container, MallRecord, Provenance } from './types.ts';

/** Words that make a name a place on the map rather than a shop. */
const BUILDING =
  /\b(mall|centre|center|hub|plaza|square|tower|building|point|market|hotel|park|museum|garden|gardens|road|street|avenue|lane|drive|quay|club|hall|library|stadium|airport|terminal|mrt|lrt|station|school|college|university|village|island|beach|bay|hill|city|complex|food court|blk|block)\b/i;

export type GeoHit = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  postalCode: string | null;
  /** A neighbourhood we know only from our own places' addresses (known.ts). */
  area?: true;
};
export type Geocoder = (query: string) => Promise<GeoHit[]>;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9@+ ]/g, ' ')
    .replace(/\s+(mall|shopping (centre|center|mall))$/, '')
    .replace(/\s+/g, ' ')
    .trim();

export function matchMall(name: string, malls: readonly MallRecord[] = MALLS): MallRecord | null {
  const n = norm(name);
  // "Tampines" is the town; only "Tampines Mall" is the mall.
  if (!n || (!/\bmall\b/i.test(name) && isAreaName(name))) return null;
  return malls.find((m) => norm(m.name) === n || m.aliases.some((a) => norm(a) === n)) ?? null;
}

export const mallById = (id: string, malls: readonly MallRecord[] = MALLS) =>
  malls.find((m) => m.id === id) ?? null;

export type ResolvedPoint = {
  label: string;
  lat: number;
  lng: number;
  address: string | null;
  prov: Provenance;
  /** What the map calls the place it found: "ASTONS (THE CENTREPOINT)" for "Astons". */
  found?: string;
  area?: true;
  /** For an official area: the rectangle a search is limited to. */
  box?: Box;
};

/**
 * A venue to test against a place. Google's coordinates are never tested against our outlines or
 * circles (its Places policy names that): for its answers, the search was limited to the area, and
 * `searchedIn` says which. Addresses are plain text and may be read for any source.
 */
export type Placed = {
  lat: number;
  lng: number;
  address: string | null;
  name?: string;
  provider?: string;
  searchedIn?: string;
};
const fromGoogle = (c: Placed) => c.provider === 'google_places';
const googleFound = (c: Placed, names: readonly string[]) => {
  const n = names.find((x) => x === c.searchedIn);
  return n ? `found by Google Maps around ${n}` : null;
};

export type ResolvedContainer = {
  container: Container;
  malls: MallRecord[];
  /** Named places that are not malls in our directory (a venue, or an area's centre). */
  points: ResolvedPoint[];
  /** Search radius around each mall or point, metres. */
  radiusM: number;
  unresolved: string[];
  /** Is a venue inside this place, and what proved it? Null means it is not. */
  proves: (c: Placed) => string | null;
  /** Named places that are no mall or area we know: perhaps a brand ("dinner at Astons"). */
  maybeBrands: string[];
};

const onemapProv = (fetchedAt: string): Provenance => ({
  source: 'onemap',
  sourceUrl: 'https://www.onemap.gov.sg',
  fetchedAt,
  status: 'verified',
});

export async function resolvePoint(
  label: string,
  geocode: Geocoder,
  fetchedAt: string,
  malls: readonly MallRecord[] = MALLS,
): Promise<ResolvedPoint | null> {
  const mall = matchMall(label, malls);
  if (mall)
    return {
      label: mall.name,
      lat: mall.lat,
      lng: mall.lng,
      address: `${mall.street}, Singapore ${mall.postalCode}`,
      prov: {
        source: 'mall_directory',
        sourceUrl: 'https://www.onemap.gov.sg',
        fetchedAt,
        status: 'verified',
      },
    };
  const st = /\b(mrt|lrt|station)\b/i.test(label) ? stationNamed(label) : null;
  if (st) return { label, lat: st.lat, lng: st.lng, address: null, prov: onemapProv(fetchedAt) };
  const hits = await geocode(label).catch(() => [] as GeoHit[]);
  const hit = hits[0];
  if (!hit) {
    // No geocoder answer: an official area or station name still has a known middle.
    const a = areaSearch(label);
    return a ? { label, lat: a.lat, lng: a.lng, address: null, prov: onemapProv(fetchedAt) } : null;
  }
  return {
    label,
    lat: hit.lat,
    lng: hit.lng,
    address: hit.address,
    prov: onemapProv(fetchedAt),
    found: hit.name,
    ...(hit.area ? { area: true as const } : {}),
  };
}

export async function resolveContainer(
  container: Container,
  geocode: Geocoder,
  fetchedAt: string,
  malls: readonly MallRecord[] = MALLS,
): Promise<ResolvedContainer> {
  const out: ResolvedContainer = {
    container,
    malls: [],
    points: [],
    radiusM: 150,
    unresolved: [],
    maybeBrands: [],
    proves: () => null,
  };
  const within = (p: { lat: number; lng: number }, c: { lat: number; lng: number }, m: number) =>
    distanceKm(p, c) * 1000 <= m;
  if (container.kind === 'radius') {
    out.points.push({
      label: 'the area you picked',
      lat: container.lat,
      lng: container.lng,
      address: null,
      prov: { source: 'user', sourceUrl: null, fetchedAt, status: 'verified' },
    });
    out.radiusM = container.meters;
    out.proves = (c) =>
      fromGoogle(c)
        ? googleFound(c, ['the area you picked'])
        : within(container, c, container.meters)
          ? 'inside the area you picked'
          : null;
    return out;
  }
  if (container.kind === 'area') {
    const names = [container.name, ...(container.or ?? [])];
    let reach = 0;
    const official: string[] = [];
    const circles: Array<{ name: string; lat: number; lng: number }> = [];
    for (const name of names) {
      const mall = matchMall(name, malls);
      if (mall) {
        out.malls.push(mall);
        continue;
      }
      const a = areaSearch(name);
      if (a) {
        official.push(name);
        out.points.push({
          label: name,
          lat: a.lat,
          lng: a.lng,
          ...(a.box ? { box: a.box } : {}),
          address: null,
          prov: onemapProv(fetchedAt),
        });
        reach = Math.max(reach, a.radiusM);
        continue;
      }
      // Not an official area ("Holland Village", "Dempsey"): the walk around where it is on the map.
      const p = await resolvePoint(name, geocode, fetchedAt, malls);
      if (!p) {
        out.unresolved.push(name);
        continue;
      }
      out.points.push(p);
      circles.push({ name, lat: p.lat, lng: p.lng });
      reach = Math.max(reach, STATION_AREA_M);
    }
    out.radiusM = reach || STATION_AREA_M;
    out.proves = (c) => {
      if (fromGoogle(c)) return googleFound(c, names);
      const o = official.find((n) => inArea(c, n));
      if (o) return `inside ${o}`;
      const k = circles.find((p) => within(p, c, STATION_AREA_M));
      return k ? `in the ${k.name} area` : null;
    };
    return out;
  }
  if (container.kind === 'street') {
    const p = await resolvePoint(container.name, geocode, fetchedAt, malls);
    if (p) out.points.push(p);
    else out.unresolved.push(container.name);
    out.radiusM = 900;
    out.proves = (c) => (onStreet(c.address, container.name) ? `on ${container.name}` : null);
    return out;
  }
  if (container.kind === 'near') {
    const p = await resolvePoint(container.name, geocode, fetchedAt, malls);
    if (p) out.points.push(p);
    else out.unresolved.push(container.name);
    out.radiusM = container.meters;
    out.proves = (c) => {
      if (fromGoogle(c)) return googleFound(c, [container.name]);
      if (inArea(c, container.name) && areaSearch(container.name)) return `in ${container.name}`;
      return p && within(p, c, container.meters)
        ? `about ${Math.max(1, Math.round((distanceKm(p, c) * 1.3 * 60) / 4.8))} min walk from ${container.name}`
        : null;
    };
    return out;
  }
  for (const name of container.names) {
    const mall = matchMall(name, malls);
    if (mall) {
      out.malls.push(mall);
      continue;
    }
    const brand = !isAreaName(name) && !BUILDING.test(name);
    if (brand) out.maybeBrands.push(name);
    const p = await resolvePoint(name, geocode, fetchedAt, malls);
    // One outlet of a chain is not where the chain is: the shops next to it are no "Astons".
    if (p?.area) {
      out.maybeBrands = out.maybeBrands.filter((b) => b !== name);
      out.points.push(p);
      out.radiusM = STATION_AREA_M;
    } else if (p && brand && norm(p.found ?? name) !== norm(name)) out.unresolved.push(name);
    else if (p) out.points.push(p);
    else out.unresolved.push(name);
  }
  // Malls are proven by proveContainment. Any other building: the same address, or its doorstep.
  out.proves = (c) => {
    const brand = c.name && out.maybeBrands.find((b) => phraseIn(b, c.name!));
    if (brand) return `it is ${brand}`;
    const area = out.points.find((x) => x.area && within(x, c, STATION_AREA_M));
    if (area && !fromGoogle(c)) return `in the ${area.label} area`;
    const p = out.points.find(
      (x) => sameBuilding(c.address, x.address) || (!fromGoogle(c) && within(x, c, 60)),
    );
    return p ? `at ${p.label}` : null;
  };
  return out;
}

const postal = (a: string | null) => /\b(\d{6})\b/.exec(a ?? '')?.[1] ?? null;
/** The same postal code, or the same house number and street. */
export function sameBuilding(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const pa = postal(a);
  const pb = postal(b);
  if (pa && pb) return pa === pb;
  const block =
    /^(\d+[a-z]?(?: [a-z]+)+? (?:road|street|avenue|drive|lane|walk|way|boulevard|quay|link|crescent)(?: \d+)?)\b/;
  const x = block.exec(plainAddress(a))?.[1];
  return !!x && plainAddress(b).startsWith(x);
}

/** True when an address string places a venue inside the mall (street address or mall name). */
export function addressInMall(address: string | null, mall: MallRecord): boolean {
  if (!address) return false;
  // Whole words only, and "Rd" is "Road": 5 Gateway Dr is not inside 15 Gateway Drive.
  const a = ` ${plainAddress(address)} `;
  return [mall.street, mall.name, mall.postalCode].some((x) => a.includes(` ${plainAddress(x)} `));
}
