import { expect, it } from 'vitest';
import {
  activityKinds,
  kindsOfMood,
  MOOD_KEYS,
  MOOD_KINDS,
  moodFit,
  moodIn,
  moodKinds,
  moodOf,
} from './moods.ts';
import { nameIn, readVibe, VIBE_CHIPS } from './aiplanner/vibe.ts';

it('uses only kinds that exist', () => {
  for (const k of [...MOOD_KEYS.flatMap((m) => kindsOfMood(m).map(([x]) => x)), ...activityKinds()])
    expect(MOOD_KINDS, k).toContain(k);
});
it('has a list of its own for every button, and looks none of them up as a name', () => {
  for (const c of VIBE_CHIPS) {
    const r = readVibe(c);
    expect(r.feels?.every((f) => MOOD_KEYS.includes(f)) && r.feels.length, c).toBeTruthy();
    expect(moodIn(r)!.size, c).toBeGreaterThan(7);
    expect(nameIn(c, r), c).toBe('');
  }
});
it('takes a strange wish as a feeling, however it is put', () => {
  for (const t of [
    'spooky',
    'something spooky',
    'haunted places',
    'creepy museum',
    'halloween',
    'ghost stories',
    'scary',
  ])
    expect(readVibe(t).feels, t).toContain('spooky');
  expect(readVibe('abandoned places').feels).toContain('forgotten');
  expect(readVibe('hidden gems').feels).toContain('odd');
  expect(nameIn('haunted places', readVibe('haunted places'))).toBe('');
  expect(readVibe('escape room').how).toBe('activity');
});
it('never calls these spooky', () => {
  const m = moodOf(['spooky'], [])!;
  const no: [string, string[]][] = [
    ['Tapa King', ['filipino_restaurant']],
    ['Dignity Kitchen', []],
    ['Centre for Ethnobotany', ['museum']],
    ['Balestier Faith, Film and Food Trail', []],
    ['Surface Noise', ['vinyl_record_store']],
    ['Hai Inn Temple', ['buddhist_place_of_worship']],
    ['Tekka Centre', []],
    ['Stal', ['art_gallery']],
    ['Royal Castles Battery Operated Rides', ['toy_store']],
    ['Crystal Jade Kitchen', ['chinese_restaurant']],
  ];
  for (const [n, k] of no) expect(moodFit(m, n, k), n).toBeNull();
  for (const n of [
    'Hell’s Museum at Haw Par Villa',
    'Ten Courts of Hell',
    'Bukit Brown Cemetery',
    'Battlebox',
    'Labrador Battery',
    'Night Safari',
  ])
    expect(moodFit(m, n)?.fit, n).toBeGreaterThan(0.8);
});
it('does not take a shop for the park it is in', () => {
  expect(moodKinds("McDonald's Bedok Reservoir Park", ['fast_food_restaurant'])).not.toContain(
    'parks',
  );
  expect(moodKinds('Small Batch @ Botanic Gardens', ['coffee_shop'])).not.toContain('gardens');
  expect(moodKinds('MoneyMax Pawnshop - Little India', ['pawn_shop'])).toEqual([]);
  expect(moodKinds('Bedok Reservoir Park')).toContain('parks');
});
