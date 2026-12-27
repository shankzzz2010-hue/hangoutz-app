// GENERATED from packages/shared/src/interestTopics.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Which Explore topic each interest belongs to (ADR-084). Signing up asks about every topic in
 * turn, and inside a topic Explore opens with what someone chose there.
 */
import { EXPLORE_TOPICS, type TopicKey } from './explore.ts';
import { interestByKey, interestCatalogue, type AgeBand, type Interest } from './interests.ts';

const BY_SECTION: Readonly<Record<string, TopicKey>> = {
  'Studying & learning': 'education',
  'Work & careers': 'education',
  'Food & drink': 'food',
  'Fitness & wellness': 'sports_fitness',
  Sports: 'sports_fitness',
  'Nature & outdoors': 'outdoors',
  'Water & adventure': 'sports_fitness',
  'Arts & crafts': 'arts_culture',
  'Music & shows': 'music_performance',
  'Games & tech': 'games_hobbies',
  'Culture & exploring': 'arts_culture',
  'Style & beauty': 'games_hobbies',
  'People & community': 'community',
};
/** Where the section alone would put it somewhere nobody would look. Some sit in two. */
const OWN: Readonly<Partial<Record<TopicKey, string>>> = {
  games_hobbies:
    'model_building building_bricks mechanical_keyboards console_custom thrifting vintage flea_markets shopping hidden_gems transit_rides stationery pets cat_cafes diy_projects photography',
  arts_culture: 'movies indie_films manga theatre musicals photography',
  outdoors:
    'urban_exploring people_watching doing_nothing kayaking canoeing paddleboarding sailing snorkelling fishing running trail_running running_clubs horse_riding outdoor_boot_camps',
  sports_fitness: 'running trail_running running_clubs cycling hiking bmx',
  community:
    'playgrounds board_games karaoke language_exchange book_clubs faith flea_markets cat_cafes',
  social_impact:
    'volunteering food_distribution mentoring elderly_befriending beach_cleanups park_cleanups animal_shelters event_volunteering blood_donation recycling climate_action tree_planting fundraising inclusion migrant_support youth_projects repair upcycling gardening',
  education: 'poetry history museums tutoring',
  music_performance: 'theatre musicals',
};
/** Those of OWN that also stay where their section puts them. */
const BOTH = new Set('language_exchange book_clubs faith horse_riding kayaking canoeing paddleboarding sailing snorkelling fishing running hiking cycling photography theatre musicals museums poetry history playgrounds board_games karaoke upcycling gardening diy_projects manga tutoring pets'.split(' ')); // prettier-ignore
const MOVED = new Map<string, TopicKey[]>();
for (const [t, keys] of Object.entries(OWN) as [TopicKey, string][])
  for (const k of keys.split(' ')) MOVED.set(k, [...(MOVED.get(k) ?? []), t]);

export function interestTopics(key: string): readonly TopicKey[] {
  const i = interestByKey(key);
  if (!i) return [];
  const home = BY_SECTION[i.group];
  const own = MOVED.get(key);
  if (!own) return home ? [home] : [];
  return BOTH.has(key) && home && !own.includes(home) ? [home, ...own] : own;
}

/** Everything to choose from in one topic: the ones with a photo first, then the rest. */
export function interestsInTopic(topic: TopicKey, band: AgeBand | null): Interest[] {
  const all = interestCatalogue().filter(
    (i) => (!i.adultsOnly || band === 'adult') && interestTopics(i.key).includes(topic),
  );
  return [
    ...all.filter((i) => i.first).sort((a, b) => a.first! - b.first!),
    ...all.filter((i) => !i.first && i.image),
    ...all.filter((i) => !i.first && !i.image),
  ];
}

export const topicLabel = (t: TopicKey) => EXPLORE_TOPICS.find((x) => x.key === t)?.label ?? t;
