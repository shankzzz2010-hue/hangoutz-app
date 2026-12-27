import { describe, expect, it } from 'vitest';

import { EXPLORE_TOPICS, topicOf } from './explore.ts';
import { interestMatch } from './interestPicks.ts';
import { INTERESTS } from './interests.ts';
import { interestsInTopic, interestTopics } from './interestTopics.ts';

describe('interests by topic', () => {
  it('puts every interest in a topic, and gives every topic plenty to choose from', () => {
    expect(INTERESTS.filter((i) => !interestTopics(i.key).length)).toEqual([]);
    for (const t of EXPLORE_TOPICS)
      expect([t.label, interestsInTopic(t.key, 'teen').length >= 12]).toEqual([t.label, true]);
    expect(topicOf('environment')).toBe('social_impact');
  });
  it('knows the thing itself from something close to it, and food from neither', () => {
    const card = (name: string, topic: string, kinds: string[] = [], kind: string | null = null) => ({ id: name, name, kind, card: { kind: 'place', name, topic, kinds, placeKind: kind, openData: true, niche: null, startsOn: null } }) as never; // prettier-ignore
    expect(interestMatch('korean_food', card('Seoul House', 'food', ['korean_restaurant']))).toEqual({ strength: 3, direct: true }); // prettier-ignore
    expect(interestMatch('korean_food', card('Blu Kouzina', 'food', ['greek_restaurant'])).strength).toBe(0); // prettier-ignore
    expect(interestMatch('kpop', card('Nunsaram Dessert', 'food', ['dessert_shop'])).strength).toBe(0); // prettier-ignore
    expect(interestMatch('gym', card('Pokemon TCG Gym', 'games_hobbies')).direct).toBe(false);
    expect(interestMatch('library_study', card('Bishan Library', 'education', [], 'library')).direct).toBe(true); // prettier-ignore
  });
});
