/** A stop in a plan is proved the way Explore and Sidequest prove it: things, feelings, wrong records. */
import { describe, expect, it } from 'vitest';

import { wishOf } from '../wish.ts';
import { withKnownAreas } from './known.ts';
import { misplaced } from './misplaced.ts';
import { resolveContainer } from './resolve.ts';
import { openPlacesFrom, searchOpenPlaces, openPlacesArgs, type OpenPlaceRow } from './open.ts';
import { parseRules } from './parse.ts';
import { closestReading, retrieveForSlot, type RetrieveSources } from './retrieve.ts';
import { feelingIn, isWrong, soughtOf } from './sought.ts';
import { requirementsFromSteps } from './steps.ts';
import type { Candidate, Slot } from './types.ts';
import { gradeFor, matchWhat, phraseIn, withActivity } from './what.ts';

const NOW = new Date('2027-01-02T10:00:00+08:00');
const MIDDLE = { lat: 1.3, lng: 103.85 };
const slotOf = (what: string, where?: string): Slot =>
  withActivity(requirementsFromSteps([{ what, ...(where ? { where } : {}) }], NOW).slots[0]!);
let n = 0;
const row = (name: string, kinds: string[], more: Partial<OpenPlaceRow> = {}): OpenPlaceRow => ({ id: `r${++n}`, name, category: 'activity', kinds, address: '1 Test Road', ...MIDDLE, website: null, confidence: 0.95, checked_on: '2026-12-01', spot_ok: true, ...more }); // prettier-ignore
const find = (slot: Slot, rows: OpenPlaceRow[], dietary: string[] = [], more: Partial<RetrieveSources> = {}) =>
  retrieveForSlot(slot, null, MIDDLE, { google: null, catalogue: null, osm: null, open: openPlacesFrom(rows, NOW.toISOString()), fetchedAt: NOW.toISOString(), ...more }, dietary); // prettier-ignore
const place = (name: string, provider: Candidate['provider'], tags: string[] = []): Candidate => ({ id: `${provider}:${name}`, provider, providerId: name, name, category: 'other', ...MIDDLE, address: null, cuisine: [], tags, cuisineProv: null, mallId: null, containmentProv: null, cost: null, hours: null, rating: null, photoUrl: null, prov: { source: 'overture', sourceUrl: null, fetchedAt: NOW.toISOString(), status: 'verified' }, attribution: null }) as Candidate; // prettier-ignore

describe('records known to be wrong', () => {
  it('never come from open data, and a Google place is never tested against an outline', async () => {
    const far = { lat: 1.4, lng: 103.8 };
    expect(misplaced({ name: 'Siloso Beach', openData: true, ...far })).toBe(true);
    expect(misplaced({ name: 'Siloso Beach', openData: false, ...far })).toBe(false);
    expect(isWrong({ ...place('Siloso Beach', 'overture'), ...far })).toBe(true);
    expect(isWrong({ ...place('Siloso Beach', 'google_places'), ...far })).toBe(false);
    const got = await find(slotOf('beach'), [
      row('Phuket Patong Beach', ['beach']),
      row('Siloso Beach', ['beach'], { lat: 1.31 }),
      row('Changi Beach Park', ['beach']),
    ]);
    expect(got.inside.map((c) => c.name)).toEqual(['Changi Beach Park']);
  });
});

describe('a thing', () => {
  it('is proved by its own table, and what may have it is only similar', async () => {
    const slot = slotOf('dim sum');
    const eat = { category: 'restaurant' as const };
    const got = await find(slot, [
      row('Swee Choon', ['chinese_restaurant', 'dim_sum_restaurant'], eat),
      row('Golden Hall', ['dim_sum_restaurant'], eat),
      row('Corner Pasta', ['italian_restaurant'], eat),
    ]);
    const by = new Map(got.inside.map((c) => [c.name, c]));
    expect(by.get('Swee Choon')?.similar).toBeUndefined();
    expect(gradeFor(by.get('Swee Choon')!, slot)).toBe(2);
    expect(by.get('Golden Hall')?.similar).toBe('may have dim sum');
    expect(gradeFor(by.get('Golden Hall')!, slot)).toBe(0);
    expect(by.get('Corner Pasta')?.similar).not.toBe('may have dim sum');
  });
  it('respects what it is not, for our places only', () => {
    const slot = slotOf('crystals');
    expect(matchWhat(place('Harmony Gem Crystals', 'overture'), slot).ok).toBe(true);
    expect(matchWhat(place('Crystals Cube', 'overture'), slot).ok).toBe(false);
    expect(matchWhat(place('Crystals Cube', 'google_places'), slot).ok).toBe(true);
  });
  it('leaves words nobody knows as they were', () => {
    for (const what of ['whale watching', 'wild horses', 'laksa'])
      expect(soughtOf(slotOf(what)), what).toBeNull();
  });
  it('is not taken for the name of the one shop that says it', async () => {
    const got = await find(slotOf('cheesecake'), [
      row('Test Freshly Baked Cheesecake', ['bakery'], { category: 'cafe' }),
      row('Letao', ['dessert_shop'], { category: 'cafe' }),
    ]);
    expect(got.reading).toBeUndefined();
    expect(got.inside.filter((c) => !c.similar)).toHaveLength(2);
  });
});

describe('a feeling', () => {
  it.each(['somewhere spooky', 'stressed', 'feeling adventurous', 'romantic but cheap', 'something romantic', 'I want to scream'])('%s is read as one', (said) => {
    expect(feelingIn(said)).not.toBeNull();
    for (const slot of [slotOf(said), parseRules(said, NOW).slots[0]!]) {
      expect(soughtOf(slot)?.feeling).toBe(true);
      expect(closestReading(slot)).toBeNull();
      expect(slot.activity).toBeUndefined();
    }
  }); // prettier-ignore
  it.each(['wild horses', 'romantic dinner', 'chill cafe', 'quiet library', 'cute dogs', 'plan a fun day', 'wild wild wet', 'somewhere wild to see horses'])('%s is not only a feeling', (said) => {
    expect(feelingIn(said)).toBeNull();
  }); // prettier-ignore
  it('shows only places that give it', async () => {
    const got = await find(slotOf('somewhere spooky'), [
      row('Trapped Escape Room', ['escape_room']),
      row('Sunny Hawker Centre', ['food_court'], { category: 'food_court' }),
    ]);
    expect(got.inside.filter((c) => !c.similar).map((c) => c.name)).toEqual(['Trapped Escape Room']); // prettier-ignore
  });
  it('keeps the place named with it', () => {
    expect(slotOf('somewhere chill', 'Bugis').container).toMatchObject({ name: 'Bugis' });
  });
});

describe('words', () => {
  it('match whole words, or names run together', () => {
    expect(phraseIn('mala', 'Restoran Malaysian')).toBe(false);
    expect(phraseIn('harry potter', 'Harrypotter Cafe')).toBe(true);
    expect(phraseIn('art science', 'ArtScience Museum')).toBe(true);
    expect(phraseIn('kpop', 'House of K-Pop')).toBe(true);
    const search = (what: string, rows: OpenPlaceRow[]) =>
      openPlacesArgs({ ...MIDDLE, radiusM: 5000, kind: 'activity', venue: what }).flatMap((a) => searchOpenPlaces(rows, a).map((r) => r.name)); // prettier-ignore
    const rows = [row('Guatemala Coffee', []), row('Mala Hotpot', []), row('Harrypotter Cafe', [])];
    expect(search('mala', rows)).toEqual(['Mala Hotpot']);
    expect(search('harry potter', rows)).toEqual(['Harrypotter Cafe']);
  });
  it('a film camera is no film, and "lah" is no part of a place', () => {
    expect(slotOf('film camera').kind).toBe('activity');
    expect(slotOf('a film').kind).toBe('movie');
    expect(parseRules('makan at bugis lah', NOW).slots[0]!.container).toMatchObject({ name: 'Bugis' }); // prettier-ignore
    expect(parseRules('lor mee at bedok', NOW).slots[0]!.dish ?? 'lor mee').toContain('lor mee');
  });
  it('short forms are the whole word', () => {
    expect(parseRules('jap food', NOW).slots[0]).toMatchObject({ kind: 'meal', cuisine: ['japanese'] }); // prettier-ignore
    expect(feelingIn('i feel lonely and want to be around people')).not.toBeNull();
    expect(parseRules('i feel lonely and want to be around people', NOW).slots[0]).not.toHaveProperty('container'); // prettier-ignore
  });
  it('an occasion is not a dish', () => {
    for (const said of ['atas dinner', 'nice restaurant for anniversary'])
      expect(parseRules(said, NOW).slots[0]).not.toHaveProperty('dish');
  });
});

describe('meals', () => {
  const eat = { category: 'restaurant' as const };
  it('look across the island for something particular, and say how far it is', async () => {
    const far = row('Halal Seoul Grill', ['korean_restaurant'], { ...eat, lat: 1.44, lng: 103.79 });
    const got = await find(slotOf('korean food'), [far], ['halal'], { beside: true });
    expect(got.inside.map((c) => c.name)).toEqual(['Halal Seoul Grill']);
    expect(got.notes.join()).toMatch(/nearest halal korean we know of is about 17 km away/);
  });
  it('dinner is not a tea merchant or an ice cream shop', () => {
    const slot = slotOf('dinner');
    const c = (name: string, tags: string[]) => ({ ...place(name, 'overture', tags), ...eat });
    expect(matchWhat(c('Leaf & Co', ['tea_store']), slot).ok).toBe(false);
    expect(matchWhat(c('Scoops', ['ice_cream_shop']), slot).ok).toBe(false);
    expect(matchWhat(c('Mama’s', ['thai_restaurant', 'dessert_shop']), slot).ok).toBe(true);
  });
  it('a diet holds however the food was read', () => {
    const slot = slotOf('vegetarian buffet');
    const c = { ...place('Penang Culture Buffet', 'overture', ['restaurant']), ...eat };
    expect(matchWhat(c, slot, ['vegetarian']).ok).toBe(false);
    const cake = { ...place('Letao', 'overture', ['dessert_shop']), category: 'cafe' as const };
    expect(matchWhat(cake, slotOf('cheesecake'), ['halal']).ok).toBe(false);
  });
});

it('finds a thing by the brands that sell it, and never by everything', () => {
  const shoes = wishOf('basketball shoes')!;
  expect(new RegExp(shoes.find!.replace(/\\y/g, '\\b')).test('foot locker')).toBe(true);
  for (const t of ['high tea', 'yarn', 'halal korean', 'gardening', 'robots', 'rooftop view']) {
    const f = wishOf(t)?.find;
    if (f) expect(new RegExp(f.replace(/\\y/g, '\\b')).test('zzqx'), t).toBe(false);
    expect(f ?? '', t).not.toMatch(/\(\?|\[\^/);
  }
});

const eating = { category: 'restaurant' as const };
describe('a diet is never dropped', () => {
  const rows = [
    row('Tonkotsu King', ['ramen_restaurant', 'japanese_restaurant'], eating),
    row('Menya Test', ['ramen_restaurant', 'japanese_restaurant'], eating),
    row('Test Halal Kitchen', ['halal_restaurant'], eating),
  ];
  it('a name that only looks halal says to check', async () => {
    const got = await find(slotOf('halal steak'), [row('Halal Corner', ['restaurant'], eating)], ['halal']); // prettier-ignore
    expect(got.inside[0]!.similar).toBe('looks halal, check first, with another dish');
  });
  it.each(['halal ramen', 'halal steak'])('%s: halal places first, and no pork', async (said) => {
    const slot = slotOf(said);
    const got = await find(slot, rows, ['halal']);
    const names = got.inside.map((c) => c.name);
    expect(names).not.toContain('Tonkotsu King');
    expect(got.inside[0]).toMatchObject({ name: 'Test Halal Kitchen', similar: 'halal, with another dish' }); // prettier-ignore
    for (const c of got.inside.slice(1)) expect(c.similar).toMatch(/not known to be halal/);
    expect(got.notes.join()).toMatch(/halal/);
  });
  it('a place known only for the dish is never the whole answer', async () => {
    const got = await find(slotOf('halal ramen'), rows.slice(0, 2), ['halal']);
    expect(got.inside).toEqual([]);
  });
  it('is not proved by the search that found it', () => {
    for (const d of ['halal', 'vegetarian']) {
      const c = { ...place('The Ramen House', 'google_places', ['ramen_restaurant']), ...eating, foundFor: `${d} ramen` }; // prettier-ignore
      expect(matchWhat(c, slotOf('ramen'), [d]).ok, d).toBe(false);
      expect(matchWhat({ ...c, tags: [`${d}_restaurant`, 'ramen_restaurant'] }, slotOf('ramen'), [d]).ok, d).toBe(true); // prettier-ignore
    }
  });
  it('a name that says pork is not saved by the search that found it', () => {
    const c = { ...place('Tonkotsu King', 'google_places', ['restaurant']), ...eating, foundFor: 'halal ramen' }; // prettier-ignore
    expect(matchWhat(c, slotOf('ramen'), ['halal']).ok).toBe(false);
  });
  it('holds for vegetarians too', async () => {
    const got = await find(slotOf('vegetarian dim sum'), [row('Golden Hall', ['dim_sum_restaurant'], eating), row('Chicken House', ['dim_sum_restaurant'], eating), row('Greens Vegetarian', ['vegetarian_restaurant'], eating)], ['vegetarian']); // prettier-ignore
    expect(got.inside.map((c) => [c.name, c.similar])).toEqual([
      ['Greens Vegetarian', 'vegetarian, with another dish'],
      ['Golden Hall', 'may have dim sum, not known to be vegetarian'],
    ]);
  });
});

describe('describing words', () => {
  const c = (name: string, tags: string[], category: Candidate['category'] = 'restaurant') => ({ ...place(name, 'catalogue', tags), category }); // prettier-ignore
  it.each([
    ['cheap dinner', c('Test Food Centre', ['food_court'], 'food_court')],
    ['budget lunch', c('Test Eating House', ['chinese_restaurant'])],
    ['cheap supper', c('Chomp Chomp Food Centre', ['food_court'], 'food_court')],
    ['late night dinner', c('Swee Choon', ['chinese_restaurant'])],
    ['anniversary dinner', c('Chez Test', ['french_restaurant'])],
    ['atas dinner', c('Chez Test', ['french_restaurant'])],
  ])('%s leads with the right sort', (said, good) => {
    const slot = slotOf(said);
    const plain = c('Ordinary Noodles', ['noodle_restaurant']);
    expect(gradeFor(good, slot)).toBe(2);
    expect(matchWhat(plain, slot).ok).toBe(true);
    expect(gradeFor(plain, slot)).toBe(0);
  });
  it('a quiet cafe says we cannot tell', async () => {
    const rows = [row('Test Cafe', ['cafe'], { category: 'cafe' })];
    expect((await find(slotOf('quiet cafe'), rows)).notes.join()).toMatch(/can’t tell how quiet/);
    expect((await find(slotOf('cafe'), rows)).notes).toEqual([]);
  });
});

describe('two words', () => {
  it('half of it is only similar', async () => {
    const got = await find(slotOf('nap cafe'), [row('Test Coffee', ['cafe', 'coffee_shop'], { category: 'cafe' })]); // prettier-ignore
    expect(got.inside.map((c) => c.similar)).toEqual(['cafe']);
    expect(got.notes.join()).toMatch(/don’t know any place for “nap cafe”/);
    const bar = slotOf('rooftop bar');
    expect(matchWhat(place('Sky Rooftop Garden', 'overture', ['park']), bar).ok).toBe(false);
    expect(matchWhat(place('Test Rooftop Bar', 'overture', ['bar']), bar).ok).toBe(true);
  });
  it('a cafe to study in is a cafe, then a library', () => {
    const slot = slotOf('cafe to study');
    expect(gradeFor(place('Test Coffee Roasters', 'catalogue', ['cafe']), slot)).toBe(2);
    expect(gradeFor(place('Test Library', 'catalogue', ['library']), slot)).toBe(1);
  });
});

describe('order and spelling', () => {
  it('takes the closest word, with the letters in order', () => {
    expect(slotOf('boling').activity).toBe('bowling');
    expect(slotOf('boxng').activity).toBe('boxing');
    for (const said of ['lan shop', 'chiong lan shop'])
      expect(soughtOf(slotOf(said))?.label).toBe('Esports & gaming cafes');
  });
  it('puts museums before galleries, and bookshops before comic shops', () => {
    const grade = (name: string, tags: string[], said: string) => gradeFor(place(name, 'catalogue', tags), slotOf(said)); // prettier-ignore
    expect(grade('Test Museum', ['museum'], 'museum')).toBeGreaterThan(0);
    expect(grade('Maya Gallery', ['art_gallery'], 'museum')).toBe(0);
    expect(grade('Wardah Books', ['bookstore'], 'bookstore')).toBe(2);
    expect(grade('Absolute Comics', ['bookstore'], 'bookstore')).toBe(0);
  });
});

describe('an area only our addresses know', () => {
  const rows = (many: number, far = 0) => Array.from({ length: many }, (_, i) => row(`Cafe ${i}`, ['cafe'], { category: 'cafe', address: `${i} Dempsey Road`, lat: 1.304 + i * far, lng: 103.81 })); // prettier-ignore
  const where = (rs: OpenPlaceRow[], name = 'Dempsey') => withKnownAreas(async () => [], openPlacesFrom(rs, NOW.toISOString()))(name); // prettier-ignore
  it('needs five places, close together', async () => {
    expect((await where(rows(5)))[0]).toMatchObject({ area: true, lat: 1.304, lng: 103.81 });
    expect(await where(rows(4))).toEqual([]);
    expect(await where(rows(6, 0.05))).toEqual([]);
    expect(await where(rows(6), 'Road')).toEqual([]);
  });
  it('is then somewhere to be in, named as an area or not', async () => {
    const geo = withKnownAreas(async () => [], openPlacesFrom(rows(6), NOW.toISOString()));
    for (const container of [
      { kind: 'area' as const, name: 'Dempsey' },
      { kind: 'venue_set' as const, names: ['Dempsey'] },
    ]) {
      const rc = await resolveContainer(container, geo, NOW.toISOString());
      expect(rc.maybeBrands).toEqual([]);
      expect(rc.proves({ ...place('X', 'overture'), lat: 1.305, lng: 103.81 })).toBe('in the Dempsey area'); // prettier-ignore
      expect(rc.proves(place('X', 'overture'))).toBeNull();
    }
  });
});
