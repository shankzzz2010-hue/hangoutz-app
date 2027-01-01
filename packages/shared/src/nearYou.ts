/**
 * nearYou: what "Near you" shows (founder, 2027-01-02, ADR-115). Distance decides, and only distance:
 * the closest first, nothing past a short ride. How interesting a place is only decides whether it may
 * be there at all.
 */
import { isOver, NEAR_YOU_M, oneOfEach, type DiscoverContext, type Judged } from './discover.ts';
import { plainness } from './generic.ts';
import { NICHE_ENOUGH, nicheOnes } from './nicheness.ts';

/** Out at the edge of Singapore there may be little within 2.5 km. Never further than this. */
export const NEAR_AT_MOST_M = 5_000;
/** With this many close by, nothing further is looked at. */
const ENOUGH = 8;
/** One street has thirty cafes: a few of each sort, so a row is not all of them. */
const OF_A_SORT = 3;

export function nearYou<J extends Judged>(
  all: readonly J[],
  ctx: Pick<DiscoverContext, 'hearts' | 'popular'> & { today: string },
  o: {
    /** How many a row has. Left out: everything close, the generic ones after the rest. */ row?: number;
  } = {},
): J[] {
  const far = (j: J) => j.metres ?? Infinity;
  const by = (a: J, b: J) => far(a) - far(b);
  const live = all.filter((j) => far(j) <= NEAR_AT_MOST_M && !isOver(j.card, ctx.today));
  const { all: finds, score } = nicheOnes(live, ctx);
  const isFind = new Set(finds);
  const c = (j: J) => j.card;
  const plain = (j: J) => c(j).kind === 'place' && plainness(c(j).name, c(j).kinds?.length ? c(j).kinds : c(j).placeKind ? [c(j).placeKind!] : null) === 2; // prettier-ignore
  /** Not a find, but real, of its own, and somewhere to go. */
  const good = (j: J) => !isFind.has(j) && !c(j).unsure && (!c(j).openData || !!c(j).sure) && j.tier < 2 && !plain(j) && (score.get(c(j).key) ?? 0) < NICHE_ENOUGH; // prettier-ignore
  const sorts = new Map<string, number>();
  const few = (j: J) => {
    const k = c(j).kind === 'event' ? 'event' : (c(j).niche?.key ?? c(j).placeKind ?? c(j).kinds?.[0] ?? '');
    sorts.set(k, (sorts.get(k) ?? 0) + 1);
    return sorts.get(k)! <= OF_A_SORT;
  }; // prettier-ignore
  const within = (m: number) => {
    const close = live.filter((j) => far(j) <= m).sort(by);
    if (!o.row) return oneOfEach(close.filter((j) => isFind.has(j) || good(j)));
    sorts.clear();
    const best = oneOfEach(close.filter((j) => isFind.has(j))).filter(few);
    const more = oneOfEach(close.filter(good)).filter(few);
    return [...best, ...more]
      .sort(m > NEAR_YOU_M ? by : () => 0)
      .slice(0, o.row)
      .sort(by);
  };
  const close = within(NEAR_YOU_M);
  // Further out only to make up the number, never to fill the row.
  const out = close.length >= ENOUGH ? close : within(NEAR_AT_MOST_M).slice(0, ENOUGH);
  if (o.row) return out;
  const had = new Set(out);
  return [...out, ...live.filter((j) => !had.has(j) && far(j) <= NEAR_YOU_M).sort(by)];
}
