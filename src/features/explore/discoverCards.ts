/** Turns our places, events and what this person chose into Explore's cards (v4 release 4, ADR-066). */
import {
  aiPlanner,
  interestLabel,
  interestPicks,
  interestMatch,
  interestStrength,
  interestTopics,
  topicOf,
  interestWords,
  isCommon,
  isOuting,
  isOver,
  likeKey,
  NICHE_BY_KEY,
  listingCostBand,
  placeCostBand,
  placeTopic,
  EXPLORE_TOPICS,
  type DiscoverCard,
  type DiscoverContext,
  type DiscoveryFacts,
  type FriendSummary,
  type PickItem,
} from '@kaki/shared';

import { exploreListing, sgDate } from '@/lib/backend/exploreEntries';
import type { ExploreItem, Listing, Place, PlaceSignal, Profile } from '@/lib/backend';

export type ExploreCardData = DiscoverCard & { item: ExploreItem };

const TOPICS = new Set<string>([...EXPLORE_TOPICS.map((t) => t.key), 'environment']);
export const keyOf = (i: ExploreItem) =>
  i.kind === 'place' ? `place:${i.place.id}` : `event:${i.listing.id}`;

const firstSentence = (s: string) => /^.*?[.!?](?=\s|$)/.exec(s.trim())?.[0] ?? s.trim();
/**
 * One line on why it is worth going: our checked line, else the first sentence we wrote about it.
 * A sentence several cards share ("Park managed by NParks.") says nothing about any of them.
 */
export function worthLine(c: DiscoverCard, shared: ReadonlySet<string>): string | null {
  if (c.facts?.why && c.facts.whySource) return c.facts.why;
  if (c.niche) return c.niche.line;
  const first = firstSentence(c.description);
  if (!first || shared.has(first) || first.split(' ').length < 4) return null;
  return first.length > 110 ? `${first.slice(0, 107).trimEnd()}…` : first;
}
export function sharedLines(cards: readonly DiscoverCard[]): ReadonlySet<string> {
  const n = new Map<string, number>();
  for (const c of cards) {
    const s = firstSentence(c.description);
    n.set(s, (n.get(s) ?? 0) + 1);
  }
  return new Set([...n].flatMap(([s, k]) => (k > 2 ? [s] : [])));
}

export function exploreCards(
  places: readonly Place[],
  listings: readonly Listing[],
  facts: ReadonlyMap<string, DiscoveryFacts>,
  today: string,
): ExploreCardData[] {
  const out: ExploreCardData[] = [];
  const events = listings.filter(exploreListing);
  const at = new Map<string, string>();
  for (const l of events) {
    if (!l.placeId || !l.startsAt) continue;
    const from = sgDate(l.startsAt);
    const to = sgDate(l.endsAt ?? l.startsAt);
    if (to >= today && Date.parse(from) - Date.parse(today) <= 14 * 86_400_000)
      at.set(l.placeId, l.title);
  }
  for (const p of places) {
    if (p.name.startsWith('SAMPLE')) continue;
    const key = `place:${p.id}`;
    out.push({
      key,
      kind: 'place',
      name: p.name,
      description: p.description,
      placeKind: p.kind,
      topic: (p.niche && NICHE_BY_KEY.get(p.niche)?.topic) || placeTopic(p.kind),
      niche: p.niche ? (NICHE_BY_KEY.get(p.niche) ?? null) : null,
      area: p.area,
      address: p.address,
      kinds: p.openKinds ?? [],
      openData: p.openData === true,
      unsure: p.unsure === true,
      sure: p.sure === true,
      lat: p.lat,
      lng: p.lng,
      photo: p.photoUrl ? (p.photoRepresentative ? 1 : 2) : 0,
      costBand: p.priceKnown === false ? null : placeCostBand(p.priceBand),
      priceMax: null,
      startsOn: null,
      endsOn: null,
      link: p.website,
      source: null,
      checkedOn: null,
      minAge: null,
      happening: at.get(p.id) ?? null,
      facts: facts.get(key) ?? null,
      item: { kind: 'place', place: p, section: 'main' },
    });
  }
  for (const l of events) {
    const key = `event:${l.id}`;
    out.push({
      key,
      kind: 'event',
      name: l.title,
      description: l.description,
      placeKind: null,
      topic: TOPICS.has(l.categoryKey) ? l.categoryKey : null,
      area: l.area,
      lat: l.lat,
      lng: l.lng,
      photo: l.imageUrl ? (l.imageRepresentative ? 1 : 2) : 0,
      costBand: listingCostBand(l),
      priceMax: l.priceMax,
      startsOn: l.startsAt ? sgDate(l.startsAt) : null,
      endsOn: l.endsAt ? sgDate(l.endsAt) : null,
      whenText: l.whenText ?? null,
      link: l.informationUrl ?? l.registrationUrl,
      source: l.sourceUrl,
      checkedOn: l.verifiedAt ? sgDate(l.verifiedAt) : null,
      minAge: l.minimumAge,
      happening: null,
      facts: facts.get(key) ?? null,
      item: { kind: 'event', listing: l, section: 'main' },
    });
  }
  return out.filter((c) => !isOver(c, today));
}

type Because = { words: string; strength: number; direct: boolean; rank: number };

export type Chosen = {
  profile: Pick<Profile, 'interests' | 'customInterests'> | null;
  hearts: ReadonlySet<string>;
  visited: ReadonlyMap<string, string>;
  hidden: ReadonlySet<string>;
  /** Card key to the friends who shared that they like it. */
  friends: ReadonlyMap<string, readonly FriendSummary[]>;
  friendCount: number;
  popular: ReadonlySet<string>;
  signals: ReadonlyMap<string, PlaceSignal>;
  near: { lat: number; lng: number; name: string } | null;
};

export const isHiddenCard = (c: DiscoverCard, hidden: ReadonlySet<string>) =>
  hidden.has(c.key) || (!!c.placeKind && hidden.has(`kind:${c.placeKind}`));

const asPick = (c: DiscoverCard): PickItem => ({
  id: c.key,
  name: c.name,
  description: c.description,
  niche: c.niche ?? null,
  card: c,
  kind: c.placeKind,
  area: c.area,
  hasPhoto: c.photo > 0,
  everyday: isCommon(c),
});

/** The context every card is judged in, and today's own-interest cards for the For you tab. */
export function exploreContext(
  cards: readonly ExploreCardData[],
  you: Chosen,
  today: string,
): { ctx: DiscoverContext; picked: string[]; lookFor: string[] } {
  const keys = you.profile?.interests ?? [];
  const typed = you.profile?.customInterests ?? [];
  const items = cards.map(asPick);
  // One card can answer several interests: the thing itself first, then one chosen in its own topic.
  const because = new Map<string, Because>();
  const note = (id: string, b: Because) => {
    if (b.rank > (because.get(id)?.rank ?? -1)) because.set(id, b);
  };
  const topicNow = new Map(cards.map((c) => [c.key, c.topic ? topicOf(c.topic) : null]));
  for (const k of keys) {
    const about = items.flatMap((i) => {
      const m = interestMatch(k, i);
      return m.strength ? [{ i, m }] : [];
    });
    // An everyday place is a reason only for an interest that has little better.
    const worth = about.filter((x) => x.m.direct && !x.i.everyday).length >= 3;
    const topics = interestTopics(k);
    for (const { i, m } of about) {
      const t = topicNow.get(i.id);
      const rank = Number(m.direct) * 8 + Number(!!t && topics.includes(t)) * 4 + m.strength;
      if (!worth || !i.everyday) note(i.id, { ...m, words: interestWords(k), rank });
    }
  }
  const likedKinds = new Map<string, { count: number; name: string }>();
  const dislikedKinds = new Map<string, number>();
  for (const c of cards) {
    const like = likeKey(c);
    if (like && c.item.kind === 'place' && you.hearts.has(c.item.place.id)) {
      const had = likedKinds.get(like);
      likedKinds.set(like, { count: (had?.count ?? 0) + 1, name: had?.name ?? c.name });
    }
    if (c.placeKind && you.hidden.has(c.key))
      dislikedKinds.set(c.placeKind, (dislikedKinds.get(c.placeKind) ?? 0) + 1);
  }
  const done = new Set(
    cards.flatMap((c) =>
      isHiddenCard(c, you.hidden) ||
      !isOuting(c) ||
      (c.item.kind === 'place' &&
        (you.hearts.has(c.item.place.id) || you.visited.has(c.item.place.id)))
        ? [c.key]
        : [],
    ),
  );
  const picks = interestPicks(
    keys,
    typed,
    items.filter((i) => !done.has(i.id)),
    { limit: 12, rotate: Number(today.replaceAll('-', '')) || 0 },
  );
  for (const p of picks)
    if (p.typed || p.direct || !because.get(p.item.id)?.direct)
      because.set(p.item.id, {
        words: p.typed ? p.because : interestWords(p.because),
        strength: Math.max(1, p.strength),
        direct: p.direct,
        rank: 9,
      });
  return {
    ctx: {
      today,
      because,
      likedKinds,
      dislikedKinds,
      friends: new Map([...you.friends].map(([k, ps]) => [k, ps.map((p) => p.displayName)])),
      friendCount: you.friendCount,
      popular: you.popular,
      ratings: new Map(
        [...you.signals].flatMap(([k, s]) =>
          s.average != null ? [[`place:${k}`, { average: s.average, people: s.people }]] : [],
        ),
      ),
      hearts: new Map(
        [...you.signals].flatMap(([k, s]) => (s.hearts ? [[`place:${k}`, s.hearts]] : [])),
      ),
      near: you.near,
    },
    picked: picks.map((p) => p.item.id),
    // Asked for, and nothing of ours is provably about it: the planner can look further.
    lookFor: [
      ...typed.filter((w) => !picks.some((p) => p.typed && p.because === w)),
      ...keys.filter((k) => !items.some((i) => interestStrength(k, i) > 0)).map(interestLabel),
    ].slice(0, 4),
  };
}

/** Where "Near you" looks from: the town someone gave, never an address. */
export function townPoint(area: string | null | undefined) {
  const at = area ? aiPlanner.areaCentre(area) : null;
  return at && area ? { ...at, name: area } : null;
}

export const todaySg = () => sgDate(new Date());
