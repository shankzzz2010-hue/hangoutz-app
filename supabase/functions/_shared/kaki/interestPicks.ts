// GENERATED from packages/shared/src/interestPicks.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * "Based on your interests": real places and events that are about something a person likes, each
 * with the reason. A match needs proof: a place kind that is always about the interest, or its own
 * name or description saying so. No proof, no card: we never pad.
 */
import { activityForInterest, laneFor, type LaneCard } from './activities.ts';
import { interestByKey, linkedInterests } from './interests.ts';

export type PickItem = {
  id: string;
  name: string;
  description?: string | null;
  /** A place's stored kind. Events have none. */
  kind?: string | null;
  area?: string | null;
  hasPhoto?: boolean;
  /** One of many alike (a library, a park): the odder ones go first. */
  everyday?: boolean;
  /** What it proves it is about, and how rarely people have tried it (NICHES). */
  niche?: { interests: readonly string[]; cool: number } | null;
  /** The Explore card, when this is one: then the interest's activity can answer too (ADR-072). */
  card?: LaneCard;
};
export type InterestPick<T extends PickItem> = {
  item: T;
  /** An interest key, or the words someone typed themselves. */
  because: string;
  typed: boolean;
  strength: number;
};

const plain = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
const says = (text: string, phrase: string) =>
  text.includes(` ${phrase} `) || text.includes(` ${phrase}s `);

/** 0 when nothing shows it; 3 its name says so, 2 its kind is always about it, 1 its text says so. */
export function interestStrength(key: string, item: PickItem): number {
  const i = interestByKey(key);
  if (!i) return 0;
  if (item.niche?.interests.includes(key)) return 3;
  if (i.proof.some((w) => says(plain(item.name), w))) return 3;
  const a = item.card ? activityForInterest(key) : null;
  const lane = a && !a.gap ? laneFor(a, item.card!) : null;
  if (lane) return lane.why ? 3 : 2;
  if (item.kind && i.sure.includes(item.kind)) return 2;
  // A description mentions things in passing, so the place must also be one where it can happen.
  if (item.kind && !i.kinds.includes(item.kind)) return 0;
  return i.proof.some((w) => says(plain(item.description ?? ''), w)) ? 1 : 0;
}

/**
 * Takes turns between the interests, so one of them never fills the row, and between areas.
 * `rotate` changes which come first from day to day.
 */
export function interestPicks<T extends PickItem>(
  interests: readonly string[],
  typed: readonly string[],
  items: readonly T[],
  { limit = 12, rotate = 0 }: { limit?: number; rotate?: number } = {},
): InterestPick<T>[] {
  const turn = (id: string) => {
    let h = rotate + 7;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973;
    return h;
  };
  const queues: InterestPick<T>[][] = [];
  const line = (match: (t: T) => Omit<InterestPick<T>, 'item'> | null) => {
    const q = items
      .flatMap((item) => {
        const m = match(item);
        return m ? [{ item, ...m }] : [];
      })
      .sort(
        (a, b) =>
          b.strength - a.strength ||
          Number(a.item.everyday ?? false) - Number(b.item.everyday ?? false) ||
          (b.item.niche?.cool ?? 0) - (a.item.niche?.cool ?? 0) ||
          Number(b.item.hasPhoto ?? false) - Number(a.item.hasPhoto ?? false) ||
          turn(a.item.id) - turn(b.item.id),
      );
    // "Gym" is a boxing gym or a climbing wall. A fitness corner only when there is little else.
    const worth = q.filter((p) => !p.item.everyday);
    if (q.length)
      queues.push(worth.length >= 3 ? worth : [...worth, ...q.filter((p) => p.item.everyday)]);
  };
  const known = (key: string, t: T) => {
    const strength = interestStrength(key, t);
    return strength ? { because: key, typed: false, strength } : null;
  };
  for (const key of interests) line((t) => known(key, t));
  for (const words of typed) {
    const w = plain(words).trim();
    const near = linkedInterests(words).map((i) => i.key);
    line((t) => {
      if (says(plain(t.name), w)) return { because: words, typed: true, strength: 3 };
      if (says(plain(t.description ?? ''), w)) return { because: words, typed: true, strength: 2 };
      // Close to what they typed: the reason names the interest it really matches.
      const k = near.find((n) => interestStrength(n, t) > 0);
      return k ? { because: k, typed: false, strength: 1 } : null;
    });
  }
  const out: InterestPick<T>[] = [];
  const used = new Set<string>();
  const areas = new Map<string, number>();
  while (out.length < limit && queues.some((q) => q.length)) {
    for (const q of queues) {
      if (out.length >= limit) break;
      while (q.length && used.has(q[0]!.item.id)) q.shift();
      if (!q.length) continue;
      // Among the equally sure ones, an area not shown yet goes first.
      const same = q.filter(
        (p) =>
          p.strength === q[0]!.strength &&
          !p.item.everyday === !q[0]!.item.everyday &&
          !used.has(p.item.id),
      );
      const seen = (p: InterestPick<T>) => areas.get(p.item.area ?? '') ?? 0;
      const pick = same.reduce((a, b) => (seen(b) < seen(a) ? b : a));
      q.splice(q.indexOf(pick), 1);
      used.add(pick.item.id);
      areas.set(pick.item.area ?? '', seen(pick) + 1);
      out.push(pick);
    }
  }
  return out;
}
