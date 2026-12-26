/** Where someone sets off from never reaches the model, a hash, a cache, a log or the plan itself. */
import { describe, expect, it } from 'vitest';
import { fixtureGoogle } from './fixtures.ts';
import { mockProvider } from './llm.ts';
import { generate, type PlannerDeps } from './pipeline.ts';
import { postalCode, splitStart } from './start.ts';

const CODE = '608549';
const HOME = { lat: 1.3333, lng: 103.7432 };
const NOW = new Date('2026-12-18T02:00:00Z');

function deps(sent: string[]): PlannerDeps {
  let n = 0;
  const llm = mockProvider([]);
  return {
    now: NOW,
    geocode: async (q) =>
      q === CODE
        ? [{ name: 'BLK 50', address: `50 JURONG GATEWAY ROAD SINGAPORE ${CODE}`, ...HOME, postalCode: CODE }]
        : [],
    google: fixtureGoogle(NOW).client,
    catalogue: null,
    osm: null,
    router: null,
    showtimes: null,
    llm: { ...llm, complete: (...a) => (sent.push(JSON.stringify(a)), llm.complete(...a)) },
    newId: () => `id${++n}`,
  };
} // prettier-ignore

describe('start', () => {
  it('reads a postal code however it is written, and nothing else', () => {
    for (const s of [CODE, ` ${CODE} `, `S${CODE}`, `Singapore ${CODE}`, `s(${CODE})`, `postal code ${CODE}`])
      expect(postalCode(s), s).toBe(CODE);
    for (const s of ['Toh Guan', '60854', '6085490', 'Blk 50']) expect(postalCode(s), s).toBeNull();
  }); // prettier-ignore

  it('takes a typed code out of the words, and marks anything private as not to be cached', () => {
    for (const t of [
      `korean lunch from ${CODE}`,
      `korean lunch. From Singapore ${CODE}`,
      `korean lunch, starting from ${CODE}`,
      `I live at ${CODE}, korean lunch`,
    ]) {
      const s = splitStart(t);
      expect(s.start, t).toBe(CODE);
      expect(s.text, t).not.toContain(CODE);
      expect(s.publicText ?? '', t).not.toContain(CODE);
    }
    expect(splitStart(`korean lunch at ${CODE}`).publicText).toBeNull();
    expect(splitStart('lunch, call me at 91234567').publicText).toBeNull();
    expect(splitStart('Korean  lunch', 'Toh Guan')).toEqual({
      text: 'Korean  lunch',
      start: 'Toh Guan',
      publicText: 'korean lunch',
    });
  });

  for (const [how, text, start] of [
    ['its own field', 'korean lunch at Jem', CODE],
    ['the sentence', `korean lunch at Jem from ${CODE}`, null],
  ] as const)
    it(`from ${how}: the journey is right and the code is nowhere in the answer`, async () => {
      const sent: string[] = [];
      const r = await generate(text, deps(sent), { date: '2026-12-19', start });
      if (r.kind !== 'plan') throw new Error('asked a question');
      expect(r.plan.start).toMatchObject({ label: 'Start', ...HOME });
      expect(r.plan.legs[0]).toMatchObject({ fromId: 'start' });
      expect(r.plan.home?.label).toBe('Start');
      expect(JSON.stringify([r.plan.start, r.plan.notes, r.requirements, r.plan.home])).not.toContain(CODE);
      expect(sent.join()).not.toContain(CODE);
    }); // prettier-ignore

  it('does not repeat a code it cannot find', async () => {
    const r = await generate('korean lunch at Jem', deps([]), { date: '2026-12-19', start: '999999' });
    if (r.kind !== 'plan') throw new Error('asked a question');
    expect(r.plan.start).toBeNull();
    expect(JSON.stringify(r)).not.toContain('999999');
  }); // prettier-ignore
});
