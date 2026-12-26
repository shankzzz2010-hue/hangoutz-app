import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { guessActivity } from './guess.ts';

/** The founder's list of a thousand things to do in Singapore, as people would say them. */
const THINGS = readFileSync(new URL('./fixtures/things-to-do.txt', import.meta.url), 'utf8')
  .trim()
  .split('\n');
const key = (s: string) => guessActivity(s)?.activity.key ?? null;

describe('guessing what someone means', () => {
  it('has something close for every one of a thousand things to do', () => {
    expect(THINGS).toHaveLength(1000);
    expect(THINGS.filter((t) => !key(t))).toEqual([]);
  }, 30_000);

  it.each([
    ['bus ride', 'transit'],
    ['a scenic bus ride', 'transit'],
    ['take a random double decker', 'transit'],
    ['play badminton', 'badminton'],
    ['learn to play the piano', 'play_music'],
    ['abseiling', 'climbing'],
    ['aquascaping', 'aquarium'],
    ['sunset yacht cruise', 'boats'],
    ['learn to make kaya', 'cooking'],
    ['build a gundam', 'models'],
    ['play go', 'chess'],
    ['learn bridge', 'board_games'],
    ['walk across the anderson bridge', 'civic'],
    ['volunteer at a soup kitchen', 'volunteering'],
    ['visit a kelong', 'boats'],
    ['photograph light trails', 'sunset'],
    ['make our own rings', 'crafts'],
    ['watch planes land', 'transit'],
    ['find spiral staircases', 'architecture'],
    ['silent disco', 'live_music'],
    ['omakase', 'eating_out'],
    ['chicken rice crawl', 'hawker'],
    ['go catch pokemon', 'pokemon'],
    ['paper plane competition', 'kites'],
    ['lego building with friends', 'models'],
  ])('%s is %s', (said, want) => {
    expect(key(said)).toBe(want);
  });

  it('knows a verb from a guess', () => {
    expect(guessActivity('play badminton')).toMatchObject({ sure: true });
    expect(guessActivity('abseiling')).toMatchObject({ sure: false, heard: 'abseiling' });
  });

  it('forgives spelling', () => {
    expect(['badmington', 'potery class', 'swiming', 'karoake'].map(key)).toEqual([
      'badminton',
      'pottery',
      'swimming',
      'karaoke',
    ]);
  });

  it('says nothing rather than anything', () => {
    expect(['xyzzy', 'asdf qwer', ''].map(key)).toEqual([null, null, null]);
  });
});
