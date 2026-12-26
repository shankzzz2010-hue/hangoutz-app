import { describe, expect, it } from 'vitest';
import {
  blend,
  desirability,
  discoveryScore,
  exploreScore,
  friendsScore,
  HDS_WEIGHTS,
  HEIS_WEIGHTS,
  HLAS_WEIGHTS,
  journeyScore,
  matchScore,
  EPQS_WEIGHTS,
  pageScore,
  personalBonus,
  personScore,
  searchScore,
} from './scores.ts';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('scores', () => {
  it('has weights that add up to 100', () => {
    for (const w of [HLAS_WEIGHTS, HDS_WEIGHTS, HEIS_WEIGHTS, EPQS_WEIGHTS])
      expect(sum(w)).toBe(100);
  });
  it('leaves out what is unknown and re-weights the rest', () => {
    expect(blend([[80, 1], [null, 9]]).total).toBe(80); // prettier-ignore
    expect(blend([[null, 1]]).total).toBeNull();
    expect(matchScore({ query: 90, geography: null, access: null, suitability: 90, data: 90 })).toBe(90); // prettier-ignore
  });
  it('counts the journey as 60% average and 40% worst off', () => {
    expect(journeyScore([{ minutes: 0 }, { minutes: 60 }], 60)).toBe(30);
    expect(journeyScore([{ minutes: 200 }], 60)).toBe(0);
    expect(journeyScore([])).toBeNull();
  });
  it('says nothing about a place too few people know', () => {
    expect(desirability({}).total).toBeNull();
    expect(desirability({ hangoutz: { average: 5, count: 4 }, community: 3 }).total).toBeNull();
    expect(desirability({ hangoutz: { average: 5, count: 5 } }).total).toBe(75);
    const few = desirability({ hangoutz: { average: 5, count: 5 } }).total!;
    expect(desirability({ hangoutz: { average: 4.7, count: 200 } }).total!).toBeGreaterThan(few);
  });
  it('gives a discovery nothing for a part without a reason, or evidence without a source', () => {
    const parts = { novelty: { score: 100, why: 'Opened in December' }, evidence: { score: 100, why: 'x' } };
    expect(discoveryScore(parts, true)).toBe(35);
    expect(discoveryScore(parts, false)).toBe(20);
    expect(discoveryScore({ novelty: { score: 100, why: ' ' } }, true)).toBe(0);
  }); // prettier-ignore
  it('treats no opinion as neutral and "not for me" as the strongest signal', () => {
    expect(personScore({})).toBe(50);
    expect(personScore({ direct: 'disliked' })).toBe(0);
    expect(personScore({ similarDisliked: 1 })).toBeLessThan(personScore({}));
    expect(50 - personScore({ similarDisliked: 1 })).toBeGreaterThan(personScore({ similarLiked: 1 }) - 50); // prettier-ignore
    expect(friendsScore([100], 2)).toBe(75);
    expect(friendsScore([])).toBe(50);
    expect(personalBonus(100, 100)).toBe(15);
    expect(personalBonus(0, 0)).toBe(-15);
  });
  it('never lets a missing desirability count against a place', () => {
    expect(searchScore(80, null, 0)).toBe(80);
    expect(searchScore(80, 60, 0)).toBeCloseTo(73);
    expect(exploreScore(80, null, 5)).toBe(85);
    expect(exploreScore(80, 60, 0)).toBeCloseTo(72);
    expect(searchScore(99, null, 15)).toBe(100);
  });
  it('scores an Explore page higher when it is varied', () => {
    const card = (type: string, area: string) => ({ score: 80, type, area, fresh: true, sourced: true, price: 'free', personal: false }); // prettier-ignore
    const same = Array.from({ length: 6 }, () => card('park', 'Bishan'));
    const mixed = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => card(x, x));
    expect(pageScore(mixed)).toBeGreaterThan(pageScore(same));
    expect(pageScore([])).toBe(0);
  });
});
