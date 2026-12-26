import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { INTERESTS } from './interests.ts';
import { NICHES, nicheOf, nicheSql } from './niches.ts';
import { PLACE_KIND_BY_KEY } from './placeKinds.ts';

const of = (name: string, category = 'activity', ...kinds: string[]) =>
  nicheOf({ name, category, kinds })?.key ?? null;

describe('niches', () => {
  it('needs the venue itself to prove it', () => {
    expect(of('Actualize CrossFit & Hyrox')).toBe('crossfit');
    expect(of('Boulder Movement Bugis')).toBe('climbing');
    expect(of('Boulder', 'cafe', 'cafe')).toBeNull();
    expect(of('Hear Records', 'shopping')).toBe('vinyl');
    expect(of('Ajumma’s Westgate', 'restaurant', 'korean_restaurant')).toBeNull();
    expect(of('Lakeside Grove Fitness Corner', 'activity', 'gym')).toBeNull();
  });
  it('leaves out companies, schools and children’s classes', () => {
    expect(of('Karting Supplies Pte Ltd')).toBeNull();
    expect(of('Kids Boxing Club')).toBeNull();
    expect(of('St Gabriel Secondary School Climbing Wall')).toBeNull();
  });
  it('points at real interests and kinds', () => {
    const known = new Set(INTERESTS.map((i) => i.key));
    expect(NICHES.flatMap((n) => n.interests).filter((k) => !known.has(k))).toEqual([]);
    expect(NICHES.filter((n) => !PLACE_KIND_BY_KEY.has(n.kind)).map((n) => n.key)).toEqual([]);
    expect(new Set(NICHES.map((n) => n.key)).size).toBe(NICHES.length);
  });
  it('is the same table in the newest migration that has it', () => {
    const dir = new URL('../../../supabase/migrations/', import.meta.url);
    const sql = readdirSync(dir)
      .sort()
      .map((f) => readFileSync(new URL(f, dir), 'utf8'))
      .filter((s) => s.includes('function public.open_niche('))
      .at(-1);
    expect(sql).toContain(nicheSql());
  });
});
