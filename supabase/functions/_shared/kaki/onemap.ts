// GENERATED from packages/shared/src/onemap.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * OneMap (Singapore Land Authority) geocoding: address or postal code -> lat/lng, plus the
 * nearest MRT station and walk minutes from our local station list (spec 11). Free; the
 * search API needs a token from a free OneMap account (ONEMAP_EMAIL / ONEMAP_PASSWORD).
 * `fetch` is injected so this runs in Node scripts, the admin server and tests alike.
 */
import { nearestStation, isInSingapore } from './geo.ts';
import { MRT_STATIONS } from './mrtStations.ts';

export const ONEMAP_BASE = 'https://www.onemap.gov.sg';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type GeocodeResult = {
  lat: number;
  lng: number;
  address: string;
  postalCode: string | null;
  nearestMrt: string | null;
  walkMinutes: number | null;
};

/** Exchanges OneMap account credentials for an access token (valid for about 3 days). */
export async function onemapToken(
  email: string,
  password: string,
  fetchFn: Fetch = fetch,
): Promise<string> {
  const res = await fetchFn(`${ONEMAP_BASE}/api/auth/post/getToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !body.access_token)
    throw new Error(`OneMap login failed: ${body.error ?? res.status}`);
  return body.access_token;
}

type SearchHit = { LATITUDE: string; LONGITUDE: string; ADDRESS: string; POSTAL: string };

/** Best match for an address or 6-digit postal code, or null when OneMap finds nothing. */
export async function geocode(
  query: string,
  token: string,
  fetchFn: Fetch = fetch,
): Promise<GeocodeResult | null> {
  const q = new URLSearchParams({
    searchVal: query.trim(),
    returnGeom: 'Y',
    getAddrDetails: 'Y',
    pageNum: '1',
  });
  const res = await fetchFn(`${ONEMAP_BASE}/api/common/elastic/search?${q}`, {
    headers: { Authorization: token },
  });
  if (!res.ok) throw new Error(`OneMap search failed: ${res.status}`);
  const body = (await res.json()) as { results?: SearchHit[] };
  const hit = body.results?.[0];
  if (!hit) return null;
  const point = { lat: Number(hit.LATITUDE), lng: Number(hit.LONGITUDE) };
  if (!Number.isFinite(point.lat) || !isInSingapore(point)) return null;
  const near = nearestStation(point, MRT_STATIONS);
  return {
    ...point,
    address: hit.ADDRESS,
    postalCode: /^\d{6}$/.test(hit.POSTAL) ? hit.POSTAL : null,
    nearestMrt: near?.station.code ?? null,
    walkMinutes: near?.walkMinutes ?? null,
  };
}

/** Nearest MRT for coordinates typed in by hand (no OneMap call needed). */
export function mrtFor(
  lat: number,
  lng: number,
): { nearestMrt: string; walkMinutes: number } | null {
  const near = nearestStation({ lat, lng }, MRT_STATIONS);
  return near ? { nearestMrt: near.station.code, walkMinutes: near.walkMinutes } : null;
}

export type LocationHit = {
  name: string;
  address: string;
  lat: number;
  lng: number;
  postalCode: string | null;
};

type FullHit = SearchHit & { SEARCHVAL?: string; BUILDING?: string };

const title = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .replace(/\bMrt\b/g, 'MRT');

/**
 * Up to `limit` Singapore locations for a partial query ("jurong po" -> Jurong Point). Used by
 * the location type-ahead. Duplicate buildings (one per postal block) are collapsed.
 */
export async function searchLocations(
  query: string,
  token: string,
  fetchFn: Fetch = fetch,
  limit = 8,
): Promise<LocationHit[]> {
  const q = new URLSearchParams({
    searchVal: query.trim(),
    returnGeom: 'Y',
    getAddrDetails: 'Y',
    pageNum: '1',
  });
  const res = await fetchFn(`${ONEMAP_BASE}/api/common/elastic/search?${q}`, {
    headers: { Authorization: token },
  });
  if (!res.ok) throw new Error(`OneMap search failed: ${res.status}`);
  const body = (await res.json()) as { results?: FullHit[] };
  const out: LocationHit[] = [];
  const seen = new Set<string>();
  for (const h of body.results ?? []) {
    const point = { lat: Number(h.LATITUDE), lng: Number(h.LONGITUDE) };
    if (!Number.isFinite(point.lat) || !isInSingapore(point)) continue;
    const raw = h.BUILDING && h.BUILDING !== 'NIL' ? h.BUILDING : (h.SEARCHVAL ?? h.ADDRESS);
    const name = title(raw).slice(0, 80);
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      address: title(h.ADDRESS).slice(0, 200),
      ...point,
      postalCode: /^\d{6}$/.test(h.POSTAL) ? h.POSTAL : null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** A name for a dropped pin when no building answers: what it is next to, never a made-up address. */
export function pinName(lat: number, lng: number): string {
  const near = nearestStation({ lat, lng }, MRT_STATIONS);
  return near ? `Dropped pin near ${near.station.name} MRT` : 'Dropped pin';
}

type ReverseHit = {
  BUILDINGNAME?: string;
  BLOCK?: string;
  ROAD?: string;
  POSTALCODE?: string;
  LATITUDE?: string;
  LONGITUDE?: string;
};
const real = (s: string | undefined) => {
  const t = (s ?? '').trim();
  return t && !/^(null|nil|na)$/i.test(t) ? t : null;
};

/**
 * What is at a dropped pin: the nearest building or road OneMap knows within `buffer` metres. The
 * pin stays exactly where it was put; only its name and address come from OneMap.
 */
export async function locationAt(
  lat: number,
  lng: number,
  token: string,
  fetchFn: Fetch = fetch,
  buffer = 60,
): Promise<LocationHit> {
  const fallback = { name: pinName(lat, lng), address: '', lat, lng, postalCode: null };
  const q = new URLSearchParams({
    location: `${lat},${lng}`,
    buffer: String(buffer),
    addressType: 'All',
    otherFeatures: 'Y',
  });
  const res = await fetchFn(`${ONEMAP_BASE}/api/public/revgeocode?${q}`, {
    headers: { Authorization: token },
  });
  if (!res.ok) throw new Error(`OneMap lookup failed: ${res.status}`);
  const body = (await res.json()) as { GeocodeInfo?: ReverseHit[] };
  const away = (h: ReverseHit) =>
    Math.hypot(Number(h.LATITUDE) - lat, Number(h.LONGITUDE) - lng) || 0;
  const hits = (body.GeocodeInfo ?? []).filter((h) => real(h.BUILDINGNAME) || real(h.ROAD));
  const hit = hits.sort((a, b) => away(a) - away(b))[0];
  if (!hit) return fallback;
  const street = [real(hit.BLOCK), real(hit.ROAD)].filter(Boolean).join(' ');
  const postal = real(hit.POSTALCODE);
  return {
    name: title(real(hit.BUILDINGNAME) ?? street).slice(0, 80),
    address: [title(street), postal ? `Singapore ${postal}` : null].filter(Boolean).join(', '),
    lat,
    lng,
    postalCode: postal && /^\d{6}$/.test(postal) ? postal : null,
  };
}

/** No address at all, only the country and perhaps a postal code, or words with no number in them. */
export const weakAddress = (address: string | null | undefined): boolean =>
  !/\d/.test((address ?? '').replace(/singapore|\b\d{6}\b/gi, ''));
