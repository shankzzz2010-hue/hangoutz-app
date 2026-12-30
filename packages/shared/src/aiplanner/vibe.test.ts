import { describe, expect, it } from 'vitest';

import { ACTIVITY_BY_KEY } from '../activities.ts';
import { mockProvider } from './llm.ts';
import { askVibes, needsAi, needsCare, readVibe, VIBE_CHIPS } from './vibe.ts';

describe('reading a vibe', () => {
  it('answers every vibe on the page with several activities that exist', () => {
    for (const v of VIBE_CHIPS) {
      const r = readVibe(v);
      expect([v, r.how, r.took]).toEqual([v, 'feeling', v]);
      expect(r.activities.length).toBeGreaterThanOrEqual(6);
      expect(r.activities.filter((k) => !ACTIVITY_BY_KEY.has(k))).toEqual([]);
    }
  });
  it('takes what people really type', () => {
    expect(readVibe('im so bored rn').took).toBe('Bored');
    expect(readVibe('somewhere fancy').took).toBe('Fancy');
    expect(VIBE_CHIPS.join()).not.toMatch(/main character|fancy/i);
    expect(readVibe('sad and hungry').took).toContain('Hungry');
    expect(readVibe('pottery').activities).toEqual(['pottery']);
    expect(readVibe('climbing or karaoke').activities).toEqual(expect.arrayContaining(['climbing', 'karaoke'])); // prettier-ignore
    expect(readVibe('   ')).toEqual({ activities: [], took: null, how: 'none' });
    expect(needsAi(readVibe('villain era'))).toBe(true);
    expect(needsAi(readVibe('chill'))).toBe(false);
  });
  it('keeps only activities on our list from a model, and says null when it gives none', async () => {
    const ok = mockProvider([{ when: 'villain', text: JSON.stringify({ items: [{ n: 1, pick: ['boxing', 'made_up', 'boxing', 'thrills'] }, { n: 2, pick: [] }] }) }]); // prettier-ignore
    expect(await askVibes(['villain era', 'zzz'], ok)).toEqual([['boxing', 'thrills'], null]);
    expect(await askVibes(['villain era'], null)).toEqual([null]);
  });
  it('answers someone in danger with care, and never sends their words anywhere', async () => {
    for (const t of ['i want to die', 'kms', 'I don’t want to be here', 'end it all'])
      expect(needsCare(t)).toBe(true);
    for (const t of ['dying to eat ramen', 'killer view', 'to die for cakes', 'dead tired'])
      expect(needsCare(t)).toBe(false);
    let asked = 0;
    const spy = { ...mockProvider([]), complete: async () => { asked++; throw new Error('no'); } }; // prettier-ignore
    expect(await askVibes(['i want to die'], spy as never)).toEqual([null]);
    expect(asked).toBe(0);
  });
});
