import {
  closestCards,
  fixSpelling,
  guessActivity,
  properWords,
  readSearch,
  searchCards,
  type ExploreFilters,
  type Judged,
} from '@kaki/shared';

import { listingEntry, placeEntry } from '@/lib/backend/exploreEntries';

import type { ExploreCardData } from './discoverCards';

export type ExploreJudged = Judged<ExploreCardData>;

export const entryOf = ({ card }: ExploreJudged) =>
  card.item.kind === 'place' ? placeEntry(card.item.place) : listingEntry(card.item.listing);

/** A search in the words people use: "free this weekend" and "rainy day" before any name. */
export type Found = {
  items: ExploreJudged[];
  /** A spelling put right, to say so. */
  mended: string | null;
  /** The closest activity we know, and how many exact answers came before it. */
  closest?: string;
  exact?: number;
};
export function find(all: ExploreJudged[], filters: ExploreFilters, today: string): Found {
  const said = readSearch(properWords(filters.query), today);
  const plain = !said.days && !said.free && !said.indoors && !said.events;
  const pool = plain
    ? all
    : all.filter((j) => {
        const { startsOn, endsOn } = j.card;
        if (said.events && j.card.kind !== 'event') return false;
        if (said.days && !(startsOn && startsOn <= said.days.to && (endsOn ?? startsOn) >= said.days.from)) return false; // prettier-ignore
        const e = entryOf(j);
        return (!said.free || e.costBand === 'free') && (!said.indoors || e.weather === 'indoor');
      });
  // Best first: a search box is no place for the whole catalogue in alphabetical order.
  const byWorth = (xs: ExploreJudged[]) => [...xs].sort((a, b) => a.tier - b.tier || b.score - a.score); // prettier-ignore
  const look = (q: string) => (q ? searchCards(pool, q, today) : byWorth(pool));
  const items = look(said.rest);
  /** The closest thing we know, after whatever was found, and what to call it. */
  const closest = (found: ExploreJudged[]) => {
    const near = said.rest ? closestCards(pool, said.rest, today, found) : null;
    return near ? { items: [...found, ...near.items], closest: near.label, exact: found.length } : { items: found }; // prettier-ignore
  };
  if (items.length)
    return {
      ...closest(items),
      mended: said.rest ? (guessActivity(said.rest)?.meant ?? null) : null,
    };
  // Words that only looked like a filter ("Free Solo"): search them as they were typed.
  const typed = plain ? [] : searchCards(all, filters.query, today);
  if (typed.length) return { ...closest(typed), mended: null };
  const mended = fixSpelling(said.rest, all.map((j) => `${j.card.name} ${j.card.area ?? ''}`)); // prettier-ignore
  const again = mended ? look(mended) : [];
  return again.length ? { ...closest(again), mended } : { ...closest([]), mended: null };
}
