// GENERATED from packages/shared/src/aiplanner/maps.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * What the map and the timeline both draw from: a leg's own route segments. A line is drawn only
 * where the routing service sent a path; a stop with no route is a pin and a link, never a guess.
 */
import type { Leg, LegSegment, Plan } from './types.ts';

type Pt = { lat: number; lng: number };

/** Google's encoded polyline format (OneMap uses it too), five decimal places. */
export function decodePath(s: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let r = 0;
    let shift = 0;
    let b = 32;
    while (b >= 32 && i < s.length) {
      b = s.charCodeAt(i++) - 63;
      r |= (b & 31) << shift;
      shift += 5;
    }
    return r & 1 ? ~(r >> 1) : r >> 1;
  };
  while (i < s.length) {
    lat += next();
    lng += next();
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

export type MapLine = { points: [number, number][]; dotted: boolean; color: string; label: string };

/** The lines' own colours on the official network map; a bus and a car get their own. */
const LINE_COLOR: Record<string, string> = {
  NS: '#D42E12',
  EW: '#009645',
  CG: '#009645',
  NE: '#9900AA',
  CC: '#E08600',
  CE: '#E08600',
  DT: '#005EC4',
  TE: '#9D5B25',
};
const WALK = '#5B6472';
const BUS = '#1E6FD9';

export const segmentColor = (s: LegSegment) =>
  s.mode === 'walk' ? WALK : s.mode === 'mrt' ? (LINE_COLOR[s.line ?? ''] ?? '#748477') : BUS;

/** "Bus 98 · Opp Toh Guan to Jurong East Int · 12 min". */
export function segmentText(s: Omit<LegSegment, 'path'>): string {
  const who =
    s.mode === 'walk'
      ? 'Walk'
      : s.mode === 'drive'
        ? 'Drive'
        : `${s.mode === 'bus' ? 'Bus' : 'MRT'}${s.line ? ` ${s.line}${s.mode === 'mrt' ? ' line' : ''}` : ''}`;
  const where =
    s.mode === 'walk' || s.mode === 'drive'
      ? s.to
        ? ` to ${s.to}`
        : ''
      : s.from && s.to
        ? `, ${s.from} to ${s.to}`
        : '';
  return `${who}${where} · ${s.minutes} min`;
}

export function linesFor(legs: readonly Pick<Leg, 'segments'>[]): MapLine[] {
  return legs.flatMap((l) =>
    (l.segments ?? []).flatMap((s) => {
      const points = s.path ? decodePath(s.path) : [];
      return points.length > 1
        ? [{ points, dotted: s.mode === 'walk', color: segmentColor(s), label: segmentText(s) }]
        : [];
    }),
  );
}

const at = (p: Pt) => `${p.lat},${p.lng}`;
const TRAVEL: Record<Leg['mode'], string> = {
  walk: 'walking',
  public: 'transit',
  drive: 'driving',
};
/** Opens Google Maps with directions for one leg. A plain link: no key, no call, no cost. */
export const googleLegUrl = (from: Pt, to: Pt, mode: Leg['mode']) =>
  `https://www.google.com/maps/dir/?api=1&origin=${at(from)}&destination=${at(to)}&travelmode=${TRAVEL[mode]}`;

/** The whole day in order. Google Maps takes stops on the way for any mode but transit. */
export function googleDayUrl(points: readonly Pt[]): string | null {
  if (points.length === 0) return null;
  if (points.length === 1)
    return `https://www.google.com/maps/search/?api=1&query=${at(points[0]!)}`;
  const mid = points.slice(1, -1).slice(0, 8);
  return `https://www.google.com/maps/dir/?api=1&origin=${at(points[0]!)}&destination=${at(points.at(-1)!)}${
    mid.length ? `&waypoints=${encodeURIComponent(mid.map(at).join('|'))}` : ''
  }`;
}

/** Where a leg starts and ends: the starting point, a stop, or home. */
export function legEnds(plan: Plan, leg: Leg): { from: Pt; to: Pt } | null {
  const find = (id: string): Pt | null =>
    plan.stops.find((s) => s.id === id)?.candidate ??
    (id === 'home' ? (plan.home ?? null) : id === 'start' ? (plan.start ?? null) : null);
  const from = find(leg.fromId);
  const to = find(leg.toId);
  return from && to ? { from, to } : null;
}

/** Google's place data may only be shown on Google's own map. */
export const hasGoogleContent = (plan: Plan) =>
  plan.stops.some((s) => s.candidate.provider === 'google_places') ||
  plan.legs.some((l) => l.prov.source === 'google_routes');
