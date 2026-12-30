/// <reference types="node" />
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { TOWNS } from './aiplanner/areas.ts';
import { interestPicks } from './interestPicks.ts';
import {
  ageBand,
  birthYearRange,
  INTERESTS,
  INTEREST_KEYS,
  interestByKey,
  linkedInterests,
  namedInterest,
  relatedTiles,
  searchInterests,
  sharedInterests,
  tileOrder,
} from './interests.ts';

describe('interests', () => {
  it('has unique keys', () => {
    expect(new Set(INTEREST_KEYS).size).toBe(INTERESTS.length);
  });

  it('finds interests by a few letters, including aliases', () => {
    // Bouldering is an interest of its own since v4; before, it was a word for climbing.
    expect(searchInterests('boul')[0]?.key).toBe('bouldering');
    expect(searchInterests('bball')[0]?.key).toBe('basketball');
    expect(searchInterests('bo').map((i) => i.key)).toContain('board_games');
    expect(searchInterests('zzzz')).toEqual([]);
  });

  it('has at least 220, each with links to others that exist', () => {
    expect(INTERESTS.length).toBeGreaterThanOrEqual(220);
    for (const i of INTERESTS)
      for (const r of i.related) expect(interestByKey(r), `${i.key} -> ${r}`).toBeDefined();
  });

  it('studying opens what goes with it, and nothing already shown', () => {
    const first = relatedTiles('studying', new Set(['studying']), 6, 'teen');
    expect(first.length).toBeGreaterThanOrEqual(4);
    const next = relatedTiles(first[0]!, new Set(['studying', ...first]), 6, 'teen');
    expect(next.some((k) => first.includes(k) || k === 'studying')).toBe(false);
  });

  it('keeps adults-only interests away from everyone not known to be an adult', () => {
    for (const band of ['teen', null] as const) {
      expect(tileOrder(band)).not.toContain('first_dates');
      expect(searchInterests('first dates', band).map((i) => i.key)).not.toContain('first_dates');
      expect(namedInterest('First dates', band)).toBeFalsy();
    }
    expect(tileOrder('adult')).toContain('first_dates');
  });

  it('links typed words to interests we know, or leaves them as words', () => {
    expect(linkedInterests('mechanical keyboards', 'teen').length).toBeGreaterThan(0);
    expect(linkedInterests('qwertyuiop', 'teen')).toEqual([]);
  });

  it('gives a card only with proof, never as padding', () => {
    const items = [
      { id: 'a', name: 'Jurong Regional Library', kind: 'library', area: 'Jurong East' },
      { id: 'b', name: 'Beach Road Police Station', kind: 'historic_site', area: 'Kallang' },
      { id: 'c', name: 'Bishan Library', kind: 'library', area: 'Bishan' },
    ];
    const picks = interestPicks(['studying', 'beaches'], [], items);
    expect(picks.map((p) => p.item.id).sort()).toEqual(['a', 'c']);
    expect(picks.every((p) => p.because === 'studying')).toBe(true);
    expect(interestPicks([], ['police station'], items)).toMatchObject([
      { item: { id: 'b' }, because: 'police station', typed: true },
    ]);
  });

  it('lists shared interests in a stable order', () => {
    const both = sharedInterests(['chess', 'gym', 'anime'], ['anime', 'chess']);
    expect([...both].sort()).toEqual(['anime', 'chess']);
    expect(sharedInterests(['anime', 'chess'], ['gym', 'chess', 'anime'])).toEqual(both);
  });
});

describe('towns', () => {
  it('are the same list in the app and in the database', () => {
    const sql = readFileSync(
      new URL('../../../supabase/migrations/20270119000001_towns.sql', import.meta.url),
      'utf8',
    );
    expect(TOWNS).toHaveLength(27);
    for (const a of TOWNS) expect(sql).toContain(`'${a.replace(/'/g, "''")}'`);
  });
});

describe('age bands', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  it('treats anyone who could still be 17 as a teen', () => {
    expect(ageBand(2008, now)).toBe('teen'); // 17 or 18
    expect(ageBand(2007, now)).toBe('adult'); // 18 or 19
    expect(ageBand(2012, now)).toBe('teen');
  });
  it('bounds birth years', () => {
    expect(birthYearRange(now)).toEqual({ min: 1926, max: 2013 });
  });
});
