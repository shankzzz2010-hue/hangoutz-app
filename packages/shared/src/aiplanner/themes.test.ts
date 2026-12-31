import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ACTIVITY_BY_KEY } from '../activities.ts';
import { readVibe } from './vibe.ts';

/** The founder's list of every theme he could think of, one a line. */
const THEMES = readFileSync(new URL('../fixtures/themes.txt', import.meta.url), 'utf8')
  .trim()
  .split('\n');

describe('themes', () => {
  it('knows what to do about every one of them, without guessing', () => {
    expect(THEMES).toHaveLength(586);
    const lost = THEMES.flatMap((t) => {
      const r = readVibe(t);
      const ok = !['guess', 'none'].includes(r.how) && !r.loose && r.activities.length > 0;
      return ok && r.activities.every((k) => ACTIVITY_BY_KEY.has(k)) ? [] : [`${t}: ${r.how} ${r.activities.join()}`]; // prettier-ignore
    });
    expect(lost).toEqual([]);
  });
  it.each([
    ['Cryptic', 'escape_rooms'],
    ['Tea culture', 'tea'],
    ['Military history', 'war_history'],
    ['Problem-solving', 'escape_rooms'],
    ['Birdwatching', 'wildlife'],
    ['something gothic', 'architecture'],
    ['cyberpunk vibes', 'vr'],
    ['give me a cottagecore afternoon', 'farms'],
    ['girls’ day out', 'cafes'],
  ])('%s is %s', (said, first) => {
    expect(readVibe(said).activities[0]).toBe(first);
  });
});
