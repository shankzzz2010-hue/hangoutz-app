import type { PlanDuration } from '@kaki/shared';

/**
 * "Plan inspo" (founder request 2026-12-18): ten everyday plans to start from. They are ideas,
 * not listings: picking one opens the plan builder with its activities filled in, and the
 * builder picks real places for them. Photos on the cards come from a real place that fits
 * the first activity, named on the card.
 */
export type PlanIdea = {
  id: string;
  title: string;
  blurb: string;
  activities: { what: string; where?: string }[];
  duration: PlanDuration;
};

export const PLAN_IDEAS: readonly PlanIdea[] = [
  {
    id: 'hawker-walk',
    title: 'Hawker dinner and a walk',
    blurb: 'Cheap eats, then walk it off.',
    activities: [{ what: 'eat' }, { what: 'walk' }],
    duration: '2_4h',
  },
  {
    id: 'movie-supper',
    title: 'Movie night',
    blurb: 'A film, then supper.',
    activities: [{ what: 'movie' }, { what: 'supper' }],
    duration: '2_4h',
  },
  {
    id: 'beach-day',
    title: 'Beach day',
    blurb: 'Sun, cycling and seafood by the sea.',
    activities: [{ what: 'beach' }, { what: 'cycle' }, { what: 'eat' }],
    duration: 'half_day',
  },
  {
    id: 'museum-cafe',
    title: 'Museum afternoon',
    blurb: 'An exhibition, then coffee.',
    activities: [{ what: 'museum' }, { what: 'cafe' }],
    duration: '2_4h',
  },
  {
    id: 'cafe-hop',
    title: 'Cafe hopping',
    blurb: 'Two cafes, one afternoon.',
    activities: [{ what: 'cafe' }, { what: 'dessert' }],
    duration: '2_4h',
  },
  {
    id: 'nature-walk',
    title: 'Nature walk',
    blurb: 'Trees, a trail, then food.',
    activities: [{ what: 'hike' }, { what: 'eat' }],
    duration: 'half_day',
  },
  {
    id: 'games-boba',
    title: 'Games and bubble tea',
    blurb: 'Board games, arcade or bowling, plus drinks.',
    activities: [{ what: 'games' }, { what: 'bubble tea' }],
    duration: '2_4h',
  },
  {
    id: 'sports',
    title: 'Sports session',
    blurb: 'Play something, then refuel.',
    activities: [{ what: 'sports' }, { what: 'eat' }],
    duration: '2_4h',
  },
  {
    id: 'park-picnic',
    title: 'Picnic in the park',
    blurb: 'Grab food, find some grass.',
    activities: [{ what: 'park' }, { what: 'eat' }],
    duration: '2_4h',
  },
  {
    id: 'study',
    title: 'Study session',
    blurb: 'A quiet library, then a coffee break.',
    activities: [{ what: 'library' }, { what: 'cafe' }],
    duration: 'half_day',
  },
];

export const ideaById = new Map(PLAN_IDEAS.map((i) => [i.id, i]));

const SAID: Record<string, string> = {
  eat: 'dinner',
  walk: 'a walk in a park',
  cycle: 'cycling',
  games: 'board games',
  sports: 'badminton',
  cafe: 'a cafe',
  movie: 'a movie',
};
/** An idea as the rows of "Describe your day". Anything else is taken as something they typed. */
export function ideaSteps(id: string | undefined): { what: string; where: string }[] {
  const idea = id ? ideaById.get(id) : undefined;
  if (!idea) return id?.trim() ? [{ what: id.trim().slice(0, 120), where: '' }] : [];
  return idea.activities.map((a) => ({ what: SAID[a.what] ?? a.what, where: a.where ?? '' }));
}
