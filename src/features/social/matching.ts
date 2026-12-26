import { clusterByKey, type ClusterKey } from '@/features/places/clusters';
import type { Person, Place } from '@/lib/backend';

/**
 * Shared interests between you and your friends, at three levels (ADR-051):
 *
 *   1. Exact: you and a friend saved the same place.
 *   2. Category: you saved different places of the same kind (two climbing gyms).
 *   3. Theme: you both saved things in the same broad theme (a pottery class and a craft
 *      studio are both "creative"), a hint at what you might enjoy together.
 *
 * Only saves friends chose to share with you are used (the database decides that), and each
 * match says why it appeared. No scores or percentages are shown. Runs on the device over a few
 * hundred places and the saves friends share, so nothing is precomputed for every pair.
 */

/** The themes that describe what people like doing (lenses such as "Free" or "Rainy day" are not). */
export const INTEREST_THEMES: ClusterKey[] = [
  'food',
  'active',
  'play',
  'make',
  'nature',
  'heritage',
  'shopping',
];

/** Short, friendly names for a theme in a sentence ("You and Ben both like ..."). */
const THEME_PHRASE: Partial<Record<ClusterKey, string>> = {
  food: 'trying new food',
  active: 'sport and staying active',
  play: 'games and things to do with a group',
  make: 'creative workshops',
  nature: 'parks and nature',
  heritage: 'museums and heritage',
  shopping: 'markets and shopping',
};

export type SharedTheme = {
  theme: ClusterKey;
  title: string;
  /** Friends who share this theme with you, most overlap first. */
  friends: Person[];
  /** 1 = a place you both saved, 2 = the same kind of place, 3 = the same broad theme. */
  level: 1 | 2 | 3;
  /** Places you and at least one friend both saved. */
  bothSaved: string[];
  /** Kinds of place (sub-groups) you and a friend both saved, e.g. "Climbing". */
  kinds: { key: string; label: string; friends: Person[] }[];
  /** Why this card is here, in one sentence. */
  reason: string;
  /** A few places to do together: ones you both saved first, then ones in the shared kinds. */
  ideas: Place[];
  /** How many places in the theme friends saved, for ordering only (never shown as a score). */
  weight: number;
};

type Input = {
  places: readonly Place[];
  myHearts: ReadonlySet<string>;
  /** place id -> friends who saved it and share their saves with you. */
  friendHearts: ReadonlyMap<string, readonly Person[]>;
  me?: string;
};

/** "You and Ben both" / "You, Aisha and Ben all" / "You, Aisha, Ben and 2 others all". */
function youAnd(people: readonly Person[]): string {
  if (people.length === 1) return `You and ${people[0]!.displayName} both`;
  const shown = people.slice(0, 2).map((p) => p.displayName);
  const rest = people.length - shown.length;
  return rest > 0
    ? `You, ${shown.join(', ')} and ${rest} other${rest === 1 ? '' : 's'} all`
    : `You, ${shown[0]} and ${shown[1]} all`;
}

function uniquePeople(lists: Iterable<readonly Person[]>): Person[] {
  const seen = new Map<string, { p: Person; n: number }>();
  for (const list of lists) {
    for (const p of list) {
      const s = seen.get(p.id);
      if (s) s.n++;
      else seen.set(p.id, { p, n: 1 });
    }
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).map((x) => x.p);
}

export function sharedInterests({ places, myHearts, friendHearts }: Input): SharedTheme[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const out: SharedTheme[] = [];

  for (const theme of INTEREST_THEMES) {
    const cluster = clusterByKey.get(theme);
    if (!cluster) continue;
    const inTheme = places.filter(cluster.match);
    const mine = inTheme.filter((p) => myHearts.has(p.id));
    if (!mine.length) continue;
    const friendSaved = inTheme.filter((p) => (friendHearts.get(p.id)?.length ?? 0) > 0);
    if (!friendSaved.length) continue;

    // Level 1: the same place.
    const bothSaved = mine.filter((p) => (friendHearts.get(p.id)?.length ?? 0) > 0);

    // Level 2: the same kind of place.
    const kinds: SharedTheme['kinds'] = [];
    for (const sub of cluster.subs) {
      if (!mine.some(sub.match)) continue;
      const friends = uniquePeople(
        friendSaved.filter(sub.match).map((p) => friendHearts.get(p.id) ?? []),
      );
      if (friends.length) kinds.push({ key: sub.key, label: sub.label, friends });
    }

    // Level 3: the same theme.
    const themeFriends = uniquePeople(friendSaved.map((p) => friendHearts.get(p.id) ?? []));
    const level: SharedTheme['level'] = bothSaved.length ? 1 : kinds.length ? 2 : 3;

    let reason: string;
    if (level === 1) {
      const p = bothSaved[0]!;
      const who = friendHearts.get(p.id) ?? [];
      reason =
        bothSaved.length === 1
          ? `${youAnd(who)} saved ${p.name}.`
          : `${youAnd(uniquePeople(bothSaved.map((x) => friendHearts.get(x.id) ?? [])))} saved ${bothSaved.length} of the same places.`;
    } else if (level === 2) {
      const k = kinds[0]!;
      reason =
        k.friends.length === 1
          ? `${youAnd(k.friends)} like ${k.label.toLowerCase()}.`
          : `You and ${k.friends.length} friends are into ${k.label.toLowerCase()}.`;
    } else {
      reason = `${youAnd(themeFriends)} seem to enjoy ${THEME_PHRASE[theme] ?? cluster.title.toLowerCase()}.`;
    }

    // Ideas: places you both saved, then places in shared kinds that friends saved and you haven't,
    // then other places in those kinds (photos first).
    const kindMatchers = cluster.subs.filter((s) => kinds.some((k) => k.key === s.key));
    const inKinds = (p: Place) => !kindMatchers.length || kindMatchers.some((s) => s.match(p));
    const friendCount = (p: Place) => friendHearts.get(p.id)?.length ?? 0;
    const pool = inTheme
      .filter((p) => !myHearts.has(p.id) && inKinds(p))
      .sort(
        (a, b) =>
          friendCount(b) - friendCount(a) ||
          Number(!!b.photoUrl) - Number(!!a.photoUrl) ||
          a.name.localeCompare(b.name),
      );
    const ideas = [...bothSaved, ...pool].slice(0, 6);

    out.push({
      theme,
      title: cluster.title,
      friends: level === 2 ? uniquePeople(kinds.map((k) => k.friends)) : themeFriends,
      level,
      bothSaved: bothSaved.map((p) => p.id),
      kinds,
      reason,
      ideas: ideas.filter((p) => byId.has(p.id)),
      weight: bothSaved.length * 100 + kinds.length * 10 + friendSaved.length,
    });
  }

  return out.sort((a, b) => a.level - b.level || b.weight - a.weight);
}

/**
 * Places friends saved that you haven't, most friends first: "your friends' discoveries".
 * The reason names who saved it.
 */
export function friendDiscoveries(
  places: readonly Place[],
  myHearts: ReadonlySet<string>,
  friendHearts: ReadonlyMap<string, readonly Person[]>,
  limit = 8,
): { place: Place; friends: readonly Person[]; reason: string }[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  return [...friendHearts.entries()]
    .filter(([id, who]) => who.length > 0 && !myHearts.has(id) && byId.has(id))
    .map(([id, who]) => ({
      place: byId.get(id)!,
      friends: who,
      reason:
        who.length === 1 ? `Saved by ${who[0]!.displayName}` : `Saved by ${who.length} friends`,
    }))
    .sort(
      (a, b) =>
        b.friends.length - a.friends.length ||
        Number(!!b.place.photoUrl) - Number(!!a.place.photoUrl) ||
        a.place.name.localeCompare(b.place.name),
    )
    .slice(0, limit);
}

/** How much social there is to show, so Home adapts instead of showing empty sections. */
export type NetworkStage = 'none' | 'small' | 'group';
export const networkStage = (friendCount: number): NetworkStage =>
  friendCount === 0 ? 'none' : friendCount < 3 ? 'small' : 'group';
