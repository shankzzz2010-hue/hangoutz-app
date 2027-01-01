// GENERATED from packages/shared/src/aiplanner/meet.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * meet: where everybody sets off from, against the places that fit (ADR-080). The middle is the
 * point whose furthest person is as near as can be, and each tag is given to one place only.
 * Minutes are estimates until the routing service has answered for the place they look at.
 */
import { MRT_STATIONS } from '../mrtStations.ts';
import { plainness } from '../generic.ts';
import { nearestStation } from '../geo.ts';
import { farFor, type Point } from './deck.ts';
import { distanceKm } from './time.ts';
import { straightLine } from './travel.ts';

/** How long a trip is likely to take by bus and MRT, or on foot when it is close. */
export const tripMinutes = (from: Point, to: Point): number => {
  const km = distanceKm(from, to);
  return km <= 1.2
    ? Math.max(1, Math.round((km * 1.3 * 60) / 4.8))
    : straightLine(from, to, 'public', '').minutes;
};

// Singapore is small enough to be flat: kilometres east and north of a corner.
const KM = 111.32;
const COS = Math.cos((1.35 * Math.PI) / 180);
type XY = { x: number; y: number };
const flat = (p: Point): XY => ({ x: p.lng * KM * COS, y: p.lat * KM });
const round = (c: XY): Point => ({ lat: c.y / KM, lng: c.x / (KM * COS) });
const gap = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** The exact middle: the centre of the smallest circle round everyone, and how far its edge is. */
export function middleOf(from: readonly Point[]): (Point & { km: number }) | null {
  if (from.length < 2) return null;
  const ps = from.map(flat);
  const tries: XY[] = [];
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]!;
      const b = ps[j]!;
      tries.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      for (let k = j + 1; k < ps.length; k++) {
        const c = ps[k]!;
        const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
        if (Math.abs(d) < 1e-9) continue;
        const [aa, bb, cc] = [a, b, c].map((p) => p.x ** 2 + p.y ** 2) as [number, number, number];
        tries.push({
          x: (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d,
          y: (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d,
        });
      }
    }
  // The best centre is always the middle of two of them or the circle through three.
  let best = tries[0]!;
  let far = Infinity;
  for (const t of tries) {
    const r = Math.max(...ps.map((p) => gap(p, t)));
    if (r < far - 1e-9) [best, far] = [t, r];
  }
  return { ...round(best), km: far };
}

/** The station nearest a point, when one is close enough to name the point by. */
export function nearStationName(p: Point): string | null {
  const s = nearestStation(p, MRT_STATIONS);
  return s && s.metres <= 3000 ? `${s.station.name} MRT` : null;
}

export type MeetTag = { text: string; key: 'best' | 'all' | 'total' | 'person' | 'after' };
type Rated = { rating?: number | null; reviews?: number | null };
/** A few stars from three people prove little, so a rating counts in full only with many behind it. */
const TYPICAL = 4.1;
const ENOUGH = 80;
const stars = (c: Rated) =>
  c.rating
    ? (c.rating * (c.reviews ?? 0) + TYPICAL * ENOUGH) / ((c.reviews ?? 0) + ENOUGH)
    : TYPICAL;
/**
 * The one we would go to: well rated and close, never only one of the two (founder, 2026-12-28).
 * Half a star is worth about five kilometres more for everybody. Worked out on the screen from the
 * live answer; Google's rating is not kept, and is always shown beside this as Google's.
 */
export function recommend<T extends Point & Rated & { id: string; name?: string; tags?: string[] }>(
  all: readonly T[],
  from: readonly Point[],
  after: Point | null = null,
): T | null {
  if (all.length < 2) return null;
  // Never somewhere generic while there is anything else (ADR-114).
  const own = all.filter((c) => !c.name || plainness(c.name, c.tags) < 2);
  const cards = own.length ? own : all;
  const score = (c: T) => {
    const far = after ? distanceKm(after, c) * 2 : farFor(c, from);
    return stars(c) * 20 - far;
  };
  return cards.reduce((a, b) => (score(b) > score(a) ? b : a));
}

/**
 * The tiny suggestions on the map: what we recommend, and what is close. The first activity is close
 * to people's starts; every one after it is close to the place before it (ADR-082). One tag a place.
 */
export function meetTags(
  cards: readonly (Point & Rated & { id: string })[],
  from: readonly (Point & { name: string })[],
  after: (Point & { name: string }) | null = null,
): Map<string, MeetTag> {
  const out = new Map<string, MeetTag>();
  if (cards.length < 2 || (!from.length && !after)) return out;
  const least = (of: (c: Point) => number) => {
    let best = cards[0]!;
    let n = Infinity;
    for (const c of cards) {
      const v = of(c);
      if (v < n) [best, n] = [c, v];
    }
    return best;
  };
  const give = (id: string, tag: MeetTag) => void (out.has(id) || out.set(id, tag));
  const best = recommend(cards, from, after);
  if (best) give(best.id, { key: 'best', text: 'We recommend' });
  if (after) {
    give(least((c) => distanceKm(after, c)).id, { key: 'after', text: `Closest to ${after.name}` });
    return out;
  }
  const total = (c: Point) => from.reduce((n, p) => n + distanceKm(p, c), 0);
  if (from.length === 1) give(least(total).id, { key: 'all', text: 'Nearest to you' });
  if (from.length > 1) {
    const who = from.length === 2 ? 'both of you' : 'all of you';
    // The same measure as the cards: the longest trip counts as much as the usual one.
    give(least((c) => farFor(c, from)).id, { key: 'all', text: `Closest to ${who}` });
    give(least(total).id, { key: 'total', text: 'Shortest trips in all' });
    if (from.length <= 4)
      for (const p of from) {
        const c = least((x) => distanceKm(p, x));
        give(c.id, { key: 'person', text: `Closest to ${/^you$/i.test(p.name) ? 'you' : p.name}` });
      }
  }
  return out;
}
