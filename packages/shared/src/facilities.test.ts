import { describe, expect, it } from 'vitest';

import {
  meets,
  needScore,
  nearestFacility,
  readNotes,
  searchNotes,
  wantsAmenities,
} from './facilities.ts';

const park = { lat: 1.3411, lng: 103.7245, category: 'park', tags: ['park'] };

describe('notes on an activity', () => {
  it('reads what his own example asks for', () => {
    const n = readNotes('but i want it outdoors want showers etc');
    expect(n).toEqual({ needs: ['outdoor', 'shower'], extra: [] });
    expect(searchNotes(n)).toEqual({ before: 'outdoor', after: 'with showers' });
  });
  it('keeps words it cannot check for the search', () => {
    expect(readNotes('quiet, nice view, wifi')).toEqual({
      needs: ['wifi'],
      extra: ['quiet', 'view'],
    });
  });
  it('knows what is not wanted', () => {
    expect(readNotes('no dogs, not indoors').needs).toEqual(['outdoor']);
    expect(readNotes('indoor or outdoor is ok').needs).toEqual([]);
    expect(searchNotes(readNotes('not crowded')).after).toBe('');
  });
  it('tells seats outside from an outdoor place', () => {
    expect(readNotes('outdoor seating').needs).toEqual(['outdoor_seating']);
  });
  it('asks Google for more only when a note needs it', () => {
    expect(wantsAmenities(readNotes('showers and shelter').needs)).toBe(false);
    expect(wantsAmenities(readNotes('dog friendly').needs)).toBe(true);
  });
  it('reads nothing as nothing', () => {
    expect(readNotes('')).toEqual({ needs: [], extra: [] });
    expect(readNotes(null)).toEqual({ needs: [], extra: [] });
  });
});

describe('what a place has', () => {
  it('says how far a mapped facility is, and never invents one', () => {
    const [toilet, shower] = meets(park, ['toilet', 'shower']);
    expect(toilet).toMatchObject({ state: 'near' });
    expect(toilet!.text).toMatch(/^Toilets (about \d+ m away|right there)$/);
    expect(nearestFacility('shower', park)).toBeGreaterThan(600);
    expect(shower).toMatchObject({ state: 'unknown', text: 'Showers: not listed, so check first' });
  });
  it('a gym is not outdoors', () => {
    const gym = { ...park, category: 'activity', tags: ['gym'] };
    expect(meets(gym, ['outdoor'])[0]).toMatchObject({ state: 'no' });
    expect(needScore(meets(park, ['outdoor']))).toBeGreaterThan(needScore(meets(gym, ['outdoor'])));
  });
  it('takes the place’s own answer first', () => {
    expect(meets({ ...park, amenities: { parking: 'free' } }, ['parking'])[0]!.text).toBe('Free parking'); // prettier-ignore
    expect(meets({ ...park, lat: 1.2, lng: 103.65, amenities: { allowsDogs: false } }, ['dogs'])[0]!.state).toBe('no'); // prettier-ignore
  });
});
