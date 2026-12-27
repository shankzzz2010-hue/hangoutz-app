// GENERATED from packages/shared/src/aiplanner/travel.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Travel legs. Same mall: a 5 minute walk; neighbouring malls (under 400 m): 10 minutes, both
 * marked estimated. Otherwise OneMap public-transport routing (free) when available, else a
 * clearly labelled straight-line estimate. Every leg says where its minutes came from.
 */
import { ONEMAP_BASE } from '../onemap.ts';
import { distanceKm } from './time.ts';
import type { Leg, LegSegment, Provenance } from './types.ts';

export type Pt = { lat: number; lng: number; mallId?: string | null };
export type Router = (
  from: Pt,
  to: Pt,
  mode: Leg['mode'],
  date: string,
  departAt: string,
) => Promise<Leg | null>;

const est = (fetchedAt: string): Provenance => ({
  source: 'planner',
  sourceUrl: null,
  fetchedAt,
  status: 'estimated',
});

export function straightLine(
  from: Pt,
  to: Pt,
  mode: Leg['mode'],
  fetchedAt: string,
): Omit<Leg, 'fromId' | 'toId'> {
  const km = distanceKm(from, to);
  const road = km * 1.35;
  if (from.mallId && from.mallId === to.mallId)
    return {
      mode: 'walk',
      minutes: 5,
      km,
      prov: est(fetchedAt),
      note: 'Same mall, about 5 min walk (estimate)',
    };
  if (from.mallId && to.mallId && km < SAME_AREA_KM)
    return {
      mode: 'walk',
      minutes: 5,
      km,
      prov: est(fetchedAt),
      note: 'Same mall area, about 5 min walk (estimate)',
    };
  if (km < 0.4)
    return {
      mode: 'walk',
      minutes: 10,
      km,
      prov: est(fetchedAt),
      note: 'Next door: about a 10 minute walk (estimate)',
    };
  if (mode === 'walk' || km < 1.2) {
    const minutes = Math.max(5, Math.ceil((road / 4.5) * 60));
    return {
      mode: 'walk',
      minutes,
      km,
      prov: est(fetchedAt),
      note: `About ${minutes} min on foot (straight-line estimate)`,
    };
  }
  if (mode === 'drive') {
    const minutes = Math.ceil((road / 28) * 60) + 5;
    return {
      mode,
      minutes,
      km,
      prov: est(fetchedAt),
      note: `About ${minutes} min by car (straight-line estimate)`,
    };
  }
  // Fitted to real OneMap journeys across the island (2026-12-26): waiting and walking, then the ride.
  const minutes = Math.ceil(13 + km * 2.9);
  return {
    mode: 'public',
    minutes,
    km,
    prov: est(fetchedAt),
    note: `About ${minutes} min by bus or MRT (straight-line estimate)`,
  };
}

/** JEM and Westgate style neighbours: one air-conditioned or sheltered hop apart, never a drawn line. */
const SAME_AREA_KM = 0.25;

type OtpPlace = { name?: string };
type OtpLeg = {
  mode?: string;
  route?: string;
  routeShortName?: string;
  duration?: number;
  startTime?: number;
  endTime?: number;
  from?: OtpPlace;
  to?: OtpPlace;
  legGeometry?: { points?: string };
};

const stopName = (s: string | undefined) => {
  const n = (s ?? '').replace(/\s+/g, ' ').trim();
  return !n || /^(origin|destination)$/i.test(n)
    ? null
    : n
        .toLowerCase()
        .replace(/\b([a-z])/g, (m) => m.toUpperCase())
        .replace(/\bMrt\b/, 'MRT')
        .replace(/\bLrt\b/, 'LRT');
};

/** OneMap's own itinerary legs as steps: who carries you, where you board and get off, minutes, path. */
export function segmentsFromItinerary(legs: OtpLeg[] | undefined): LegSegment[] {
  return (legs ?? []).map((l) => {
    const m = (l.mode ?? 'WALK').toUpperCase();
    const sec = l.duration ?? ((l.endTime ?? 0) - (l.startTime ?? 0)) / 1000;
    return {
      mode: m === 'WALK' ? 'walk' : m === 'BUS' ? 'bus' : 'mrt',
      line: m === 'WALK' ? null : l.routeShortName || l.route || null,
      from: stopName(l.from?.name),
      to: stopName(l.to?.name),
      minutes: Math.max(1, Math.round(sec / 60)),
      path: l.legGeometry?.points || null,
    };
  });
}

export function legSummary(segments: LegSegment[]): string {
  return segments
    .map((s) =>
      s.mode === 'walk'
        ? `Walk ${s.minutes} min`
        : `${s.mode === 'bus' ? 'Bus' : 'MRT'} ${s.line ?? ''}${s.from && s.to ? ` from ${s.from} to ${s.to}` : ''}, ${s.minutes} min`.replace(
            / {2,}/g,
            ' ',
          ),
    )
    .join(' · ');
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * OneMap routing (GET /api/public/routingsvc/route, token in Authorization). Public transport uses
 * routeType=pt with date MM-DD-YYYY and time HH:MM:SS; the itinerary duration is in seconds.
 */
export function onemapRouter(
  token: () => Promise<string | null>,
  fetchedAt: string,
  fetchFn: Fetch = fetch,
): Router {
  return async (from, to, mode, date, departAt) => {
    const near = straightLine(from, to, mode, fetchedAt);
    if (near.mode === 'walk' && near.minutes === 5 && from.mallId && to.mallId)
      return { fromId: '', toId: '', ...near };
    // Walking for short hops, unless they asked to drive.
    const by = mode === 'public' && near.km < 0.8 ? 'walk' : mode;
    const t = await token().catch(() => null);
    if (!t) return null;
    const [y, m, d] = date.split('-');
    const q = new URLSearchParams({
      start: `${from.lat},${from.lng}`,
      end: `${to.lat},${to.lng}`,
      routeType: by === 'public' ? 'pt' : by === 'drive' ? 'drive' : 'walk',
    });
    if (by === 'public') {
      q.set('date', `${m}-${d}-${y}`);
      q.set('time', `${departAt}:00`);
      q.set('mode', 'TRANSIT');
      q.set('maxWalkDistance', '1000');
      q.set('numItineraries', '1');
    }
    const res = await fetchFn(`${ONEMAP_BASE}/api/public/routingsvc/route?${q}`, {
      headers: { Authorization: t },
    }).catch(() => null);
    if (!res || !res.ok) return null;
    const body = (await res.json().catch(() => null)) as {
      plan?: { itineraries?: Array<{ duration: number; legs?: OtpLeg[] }> };
      route_geometry?: string;
      route_summary?: { total_time: number };
    } | null;
    const seconds = body?.plan?.itineraries?.[0]?.duration ?? body?.route_summary?.total_time;
    if (!seconds || !Number.isFinite(seconds)) return null;
    const minutes = Math.max(1, Math.ceil(seconds / 60));
    const segments: LegSegment[] =
      by === 'public'
        ? segmentsFromItinerary(body?.plan?.itineraries?.[0]?.legs)
        : [
            {
              mode: by,
              line: null,
              from: null,
              to: null,
              minutes,
              path: body?.route_geometry || null,
            },
          ];
    const onFoot =
      by === 'walk' || (segments.length > 0 && segments.every((x) => x.mode === 'walk'));
    return {
      fromId: '',
      toId: '',
      mode: onFoot ? 'walk' : by,
      minutes,
      km: near.km,
      prov: {
        source: 'onemap',
        sourceUrl: 'https://www.onemap.gov.sg',
        fetchedAt,
        status: 'verified',
      },
      note: `${onFoot ? `${minutes} min walk` : by === 'drive' ? `${minutes} min by car` : legSummary(segments) || `${minutes} min by bus or MRT`} (OneMap route)`,
      ...(segments.some((x) => x.path) ? { segments } : {}),
    };
  };
}

/** Ways to make one journey, best first: up to three by bus and MRT, on foot when it is close, by car. */
export async function wayOptions(
  from: Pt,
  to: Pt,
  date: string,
  departAt: string,
  token: () => Promise<string | null>,
  fetchedAt: string,
  fetchFn: Fetch = fetch,
): Promise<Leg[]> {
  const near = straightLine(from, to, 'public', fetchedAt);
  const router = onemapRouter(token, fetchedAt, fetchFn);
  const [first, walk, drive] = await Promise.all([
    transitChoices(from, to, date, departAt, token, fetchedAt, fetchFn),
    near.km <= 2.5 ? router(from, to, 'walk', date, departAt).catch(() => null) : null,
    near.km > 0.8 ? router(from, to, 'drive', date, departAt).catch(() => null) : null,
  ]);
  const seen = new Set<string>();
  return [...first, walk, drive]
    .filter((l): l is Leg => !!l)
    .filter((l) => {
      const k = l.mode === 'public' ? l.note.replace(/\d+ min/g, '') : l.mode;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** The one quickest way for one person: on foot when it is close, else the fastest bus or MRT. */
export async function quickestWay(
  from: Pt,
  to: Pt,
  date: string,
  departAt: string,
  token: () => Promise<string | null>,
  fetchedAt: string,
  fetchFn: Fetch = fetch,
): Promise<Leg> {
  const near = straightLine(from, to, 'public', fetchedAt);
  const router = onemapRouter(token, fetchedAt, fetchFn);
  const walk = near.km <= 1.5 ? router(from, to, 'walk', date, departAt).catch(() => null) : null;
  const ride = near.km > 0.8 ? transitChoices(from, to, date, departAt, token, fetchedAt, fetchFn) : []; // prettier-ignore
  const found = [await walk, ...(await ride)].filter((l): l is Leg => !!l);
  return found.length
    ? found.reduce((a, b) => (b.minutes < a.minutes ? b : a))
    : { fromId: '', toId: '', ...near };
}

async function transitChoices(
  from: Pt,
  to: Pt,
  date: string,
  departAt: string,
  token: () => Promise<string | null>,
  fetchedAt: string,
  fetchFn: Fetch,
): Promise<Leg[]> {
  const t = await token().catch(() => null);
  if (!t) return [];
  const [y, m, d] = date.split('-');
  const q = new URLSearchParams({
    start: `${from.lat},${from.lng}`,
    end: `${to.lat},${to.lng}`,
    routeType: 'pt',
    date: `${m}-${d}-${y}`,
    time: `${departAt}:00`,
    mode: 'TRANSIT',
    maxWalkDistance: '1000',
    numItineraries: '3',
  });
  const res = await fetchFn(`${ONEMAP_BASE}/api/public/routingsvc/route?${q}`, {
    headers: { Authorization: t },
  }).catch(() => null);
  if (!res?.ok) return [];
  const body = (await res.json().catch(() => null)) as {
    plan?: { itineraries?: Array<{ duration: number; legs?: OtpLeg[] }> };
  } | null;
  return (body?.plan?.itineraries ?? []).flatMap((it): Leg[] => {
    if (!Number.isFinite(it.duration) || it.duration <= 0) return [];
    const segments = segmentsFromItinerary(it.legs);
    const minutes = Math.ceil(it.duration / 60);
    const onFoot = segments.every((s) => s.mode === 'walk');
    return [
      {
        fromId: '',
        toId: '',
        mode: onFoot ? 'walk' : 'public',
        minutes,
        km: distanceKm(from, to),
        prov: {
          source: 'onemap',
          sourceUrl: 'https://www.onemap.gov.sg',
          fetchedAt,
          status: 'verified',
        },
        note: `${onFoot ? `${minutes} min walk` : legSummary(segments)} (OneMap route)`,
        segments,
      },
    ];
  });
}

type GoogleStep = {
  travelMode?: string;
  staticDuration?: string;
  polyline?: { encodedPolyline?: string };
  transitDetails?: {
    stopDetails?: { departureStop?: { name?: string }; arrivalStop?: { name?: string } };
    transitLine?: { nameShort?: string; name?: string; vehicle?: { type?: string } };
  };
};
export const ROUTES_FIELDS = [
  'routes.duration',
  'routes.distanceMeters',
  'routes.legs.steps.travelMode',
  'routes.legs.steps.staticDuration',
  'routes.legs.steps.polyline.encodedPolyline',
  'routes.legs.steps.transitDetails.stopDetails.departureStop.name',
  'routes.legs.steps.transitDetails.stopDetails.arrivalStop.name',
  'routes.legs.steps.transitDetails.transitLine.nameShort',
  'routes.legs.steps.transitDetails.transitLine.name',
  'routes.legs.steps.transitDetails.transitLine.vehicle.type',
].join(',');

/**
 * Google Routes API, used only when the server has a key and the website has its map key: Google
 * routes may be shown only on a Google map. `allow` is the quota guard (80% of the free amount).
 */
export function googleRouter(
  apiKey: string,
  allow: () => Promise<boolean>,
  fetchedAt: string,
  fetchFn: Fetch = fetch,
): Router {
  return async (from, to, mode, date, departAt) => {
    const near = straightLine(from, to, mode, fetchedAt);
    if (near.mode === 'walk' && near.minutes === 5 && from.mallId && to.mallId)
      return { fromId: '', toId: '', ...near };
    const by = mode === 'public' && near.km < 0.8 ? 'walk' : mode;
    if (!(await allow())) return null;
    const pt = (p: Pt) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
    const depart = new Date(`${date}T${departAt}:00+08:00`);
    const res = await fetchFn('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': ROUTES_FIELDS,
      },
      body: JSON.stringify({
        origin: pt(from),
        destination: pt(to),
        travelMode: by === 'public' ? 'TRANSIT' : by === 'drive' ? 'DRIVE' : 'WALK',
        ...(by === 'public' ? { departureTime: depart.toISOString() } : {}),
      }),
    }).catch(() => null);
    if (!res || !res.ok) return null;
    const body = (await res.json().catch(() => null)) as {
      routes?: Array<{
        duration?: string;
        distanceMeters?: number;
        legs?: Array<{ steps?: GoogleStep[] }>;
      }>;
    } | null;
    const route = body?.routes?.[0];
    const seconds = parseInt(route?.duration ?? '', 10);
    if (!route || !Number.isFinite(seconds)) return null;
    const minutes = Math.max(1, Math.ceil(seconds / 60));
    const parts = (route.legs ?? []).flatMap((l) => l.steps ?? []);
    const segments: LegSegment[] = parts.map((s) => {
      const td = s.transitDetails;
      const bus = /BUS/.test(td?.transitLine?.vehicle?.type ?? '');
      return {
        mode: td ? (bus ? 'bus' : 'mrt') : s.travelMode === 'DRIVE' ? 'drive' : 'walk',
        line: td ? (td.transitLine?.nameShort ?? td.transitLine?.name ?? null) : null,
        from: td?.stopDetails?.departureStop?.name ?? null,
        to: td?.stopDetails?.arrivalStop?.name ?? null,
        minutes: Math.max(1, Math.round(parseInt(s.staticDuration ?? '0', 10) / 60)),
        path: s.polyline?.encodedPolyline ?? null,
      };
    });
    const onFoot = by === 'walk' || segments.every((s) => s.mode === 'walk');
    return {
      fromId: '',
      toId: '',
      mode: onFoot ? 'walk' : by,
      minutes,
      km: (route.distanceMeters ?? near.km * 1000) / 1000,
      prov: {
        source: 'google_routes',
        sourceUrl: 'https://www.google.com/maps',
        fetchedAt,
        status: 'verified',
      },
      note: `${onFoot ? `${minutes} min walk` : by === 'drive' ? `${minutes} min by car` : legSummary(segments.filter((s) => s.mode !== 'walk'))} (Google Maps route)`,
      segments,
    };
  };
}

/** One answer per pair of points and mode, so an edit re-routes only the legs that changed. */
export function rememberRoutes(
  router: Router | null,
  known: Array<{ from: Pt; to: Pt; leg: Leg }>,
): Router | null {
  const key = (a: Pt, b: Pt) => [a.lat, a.lng, b.lat, b.lng].map((n) => n.toFixed(5)).join();
  const m = new Map(known.map((k) => [key(k.from, k.to), k.leg]));
  if (!router && m.size === 0) return null;
  // Asked for but not back yet: the second one to ask waits for the same answer.
  const going = new Map<string, Promise<Awaited<ReturnType<Router>>>>();
  return async (from, to, mode, date, departAt) => {
    const k = key(from, to);
    const hit = m.get(k);
    if (hit) return hit;
    if (!router) return null;
    const asked = going.get(k) ?? router(from, to, mode, date, departAt);
    going.set(k, asked);
    try {
      const leg = await asked;
      if (leg) m.set(k, leg);
      return leg;
    } finally {
      going.delete(k);
    }
  };
}

export async function legBetween(
  fromId: string,
  toId: string,
  from: Pt,
  to: Pt,
  mode: Leg['mode'],
  date: string,
  departAt: string,
  router: Router | null,
  fetchedAt: string,
): Promise<Leg> {
  const routed = router ? await router(from, to, mode, date, departAt).catch(() => null) : null;
  return { ...(routed ?? straightLine(from, to, mode, fetchedAt)), fromId, toId };
}
