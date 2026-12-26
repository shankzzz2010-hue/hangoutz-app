import { describe, expect, it } from 'vitest';
import { generate, type PlanResult, type PlannerDeps } from './pipeline.ts';
import { fixtureGeocoder, fixtureGoogle, memoryQuota } from './fixtures.ts';
import { applyEdit } from './edit.ts';
import { toMin } from './time.ts';

// Friday 2026-12-18, 10:00 Singapore time.
const NOW = new Date('2026-12-18T02:00:00Z');
export const TEST_ONE =
  'design me a day out from Toh Guan to a Korean place in Jem/Westgate and find avengers doomsday showing after 1 and then early dinner at Jem/Westgate with western';

let n = 0;
const base = (over: Partial<PlannerDeps> = {}): PlannerDeps => ({
  now: NOW,
  geocode: fixtureGeocoder(),
  google: null,
  catalogue: null,
  osm: null,
  router: null,
  showtimes: null,
  llm: null,
  newId: () => `id${++n}`,
  ...over,
});

const JEM_WG = ['jem', 'westgate'];

describe('test number one: Toh Guan, Korean, Avengers after 1, early Western dinner', () => {
  it('asks exactly one question, "Which date?", when run interactively', async () => {
    const r = await generate(TEST_ONE, base());
    expect(r.kind).toBe('question');
    if (r.kind !== 'question') return;
    expect(r.question.text).toBe('Which date?');
    expect(r.question.quickAnswers.length).toBeGreaterThan(0);
  });

  it('with Google (recorded-shape fixtures): Korean in Jem/Westgate, movie from 13:00, Western early dinner, nothing else', async () => {
    const { client } = fixtureGoogle(NOW);
    const r = (await generate(TEST_ONE, base({ google: client }), {
      unattended: true,
    })) as PlanResult;
    expect(r.kind).toBe('plan');
    const { plan, verdict, requirements } = r;
    // Unattended: next Saturday, and it says so.
    expect(plan.date).toBe('2026-12-19');
    expect(plan.dateAssumed).toBe(true);
    expect(plan.notes.join(' ')).toMatch(/No date given.*Saturday 2026-12-19/);
    expect(plan.start?.label).toBe('Toh Guan');

    // Exactly three user slots, no extra stops.
    expect(requirements.slots).toHaveLength(3);
    expect(plan.stops).toHaveLength(3);
    expect(plan.stops.every((s) => !s.suggestion && s.slotId)).toBe(true);
    const [korean, movie, dinner] = plan.stops;

    expect(korean!.kind).toBe('meal');
    expect(korean!.candidate.cuisine).toContain('korean');
    expect(JEM_WG).toContain(korean!.candidate.mallId);
    expect(korean!.candidate.containmentProv?.status).toBe('verified');
    expect(toMin(korean!.start)).toBeGreaterThanOrEqual(toMin('11:30'));
    expect(toMin(korean!.start)).toBeLessThanOrEqual(toMin('12:30'));
    expect(korean!.candidate.name).not.toMatch(/Yuhua|Stall C/);

    expect(movie!.kind).toBe('movie');
    expect(movie!.movie!.title.toLowerCase().replace(/[^a-z ]/g, '')).toBe('avengers doomsday');
    expect(movie!.start >= '13:00').toBe(true);
    expect(JEM_WG).toContain(movie!.candidate.mallId);
    expect(movie!.candidate.name).toBe('Shaw Theatres Jem'); // from the mall directory (OneMap), not hardcoded
    // No showtime source: unverified, with a booking link, and no invented time.
    expect(movie!.movie!.showtimes.status).toBe('unverified');
    expect(movie!.movie!.showtimes.times).toEqual([]);
    expect(movie!.movie!.bookingUrl).toMatch(/^https:\/\/shaw\.sg/);
    expect(movie!.durationProv.status).toBe('estimated');

    expect(dinner!.kind).toBe('meal');
    expect(
      dinner!.candidate.cuisine.some((c) => ['western', 'italian', 'french'].includes(c)),
    ).toBe(true);
    expect(JEM_WG).toContain(dinner!.candidate.mallId);
    expect(dinner!.start >= '16:30' && dinner!.start <= '18:30').toBe(true);
    expect(toMin(dinner!.start)).toBeGreaterThanOrEqual(toMin(movie!.end));
    expect(dinner!.candidate.name).not.toMatch(/Steak Corner F/); // outside the malls

    // Travel legs between every stop and back home, each with a source.
    expect(plan.legs).toHaveLength(4);
    expect(plan.legs.at(-1)!.toId).toBe('home');
    expect(plan.legs[0]!.fromId).toBe('start');
    expect(plan.legs.every((l) => l.prov.source && l.note)).toBe(true);
    expect(plan.unfilled).toEqual([]);
    expect(['pass', 'pass_with_warnings']).toContain(verdict.status);
    expect(verdict.checks.filter((c) => !c.ok)).toEqual([]);
    expect(JSON.stringify(plan)).not.toMatch(/Representative photo/i);
  });

  it('without Google (free sources only): the cinema is still found; the meals are honest gaps, not substitutes', async () => {
    const r = (await generate(TEST_ONE, base(), { unattended: true })) as PlanResult;
    const { plan, verdict } = r;
    expect(verdict.status).toBe('partial');
    expect(plan.coverage).toBe('limited');
    expect(plan.stops.map((s) => s.kind)).toEqual(['movie']);
    expect(plan.stops[0]!.candidate.name).toBe('Shaw Theatres Jem');
    expect(plan.unfilled.map((u) => u.title)).toEqual([
      "Couldn't fill: Korean lunch",
      "Couldn't fill: Western early dinner",
    ]);
    expect(plan.unfilled[0]!.message).toMatch(/Jem or Westgate/);
    expect(plan.notes.join(' ')).toMatch(/Google Maps search is off/);
  });

  it('entering a showtime re-runs the schedule and keeps ids and votes', async () => {
    const { client } = fixtureGoogle(NOW);
    const r = (await generate(TEST_ONE, base({ google: client }), {
      unattended: true,
    })) as PlanResult;
    const movie = r.plan.stops[1]!;
    const withVote = {
      ...r.plan,
      stops: r.plan.stops.map((s) => (s.id === movie.id ? { ...s, voteIds: ['v1'] } : s)),
    };
    const e = await applyEdit(
      withVote,
      r.requirements,
      { op: 'set_showtime', stopId: movie.id, time: '13:40' },
      { router: null, now: NOW },
    );
    const m2 = e.plan.stops[1]!;
    expect(m2.id).toBe(movie.id);
    expect(m2.voteIds).toEqual(['v1']);
    expect(m2.start).toBe('13:40');
    expect(m2.movie!.enteredTime).toBe('13:40');
    expect(e.plan.stops.map((s) => s.id)).toEqual(r.plan.stops.map((s) => s.id));
    expect(e.verdict.checks.find((c) => c.id.startsWith('showtime'))?.status).toBe('verified');
    await expect(
      applyEdit(
        r.plan,
        r.requirements,
        { op: 'set_showtime', stopId: movie.id, time: '12:30' },
        { router: null, now: NOW },
      ),
    ).rejects.toThrow(/13:00/);
  });

  it('respects the quota guard: over 80% of the free cap, Google is not called and the plan says so', async () => {
    const quota = memoryQuota({
      'google_places|text_search_pro|2026-12': 4000,
      'google_places|text_search_enterprise|2026-12': 800,
    });
    const { client, fetchFn } = fixtureGoogle(NOW, { quota });
    const r = (await generate(TEST_ONE, base({ google: client }), {
      unattended: true,
    })) as PlanResult;
    expect(fetchFn.calls).toHaveLength(0);
    expect(client.blocked).toBe('quota_guard');
    expect(r.plan.coverage).toBe('limited');
    expect(r.verdict.status).toBe('partial');
  });

  it('makes at most 10 Google calls, and never asks for review texts or photos', async () => {
    const { client, fetchFn } = fixtureGoogle(NOW);
    await generate(TEST_ONE, base({ google: client }), { unattended: true });
    expect(fetchFn.calls.length).toBeLessThanOrEqual(10);
    expect(
      fetchFn.calls
        .filter((c) => c.url.endsWith(':searchText'))
        .every((c) => c.fieldMask && !/reviews|photos/.test(c.fieldMask)),
    ).toBe(true);
    // Two finalists from Google (the cinema comes from the mall directory), plus any repair.
    const details = fetchFn.calls.filter((c) => !c.url.endsWith(':searchText'));
    expect(details.length).toBeLessThanOrEqual(4);
    expect(details.every((c) => !/reviews|photos/.test(c.fieldMask ?? 'reviews'))).toBe(true);
  });
});

describe('friends\u2019 hearts per slot (server hook)', () => {
  it('names a friend who hearted the chosen venue, counts a hidden one, and never overrides the hard mall', async () => {
    const { client } = fixtureGoogle(NOW);
    const asked: string[][] = [];
    const r = (await generate(
      TEST_ONE,
      base({
        google: client,
        socialFor: async (pool) => {
          asked.push(pool.map((c) => c.id));
          const korean = pool.find((c) => c.cuisine.includes('korean'));
          // A friend hearted the decoy outside the malls; it must still not be chosen.
          const decoy = pool.find((c) => /Yuhua/.test(c.name));
          return {
            hearts: [
              ...(korean
                ? [
                    {
                      friendId: 'z',
                      friendName: 'Zara',
                      candidateId: korean.id,
                      tags: [],
                      inGroup: false,
                      placeName: korean.name,
                    },
                    {
                      friendId: 'hidden-1',
                      friendName: null,
                      candidateId: korean.id,
                      tags: [],
                      inGroup: false,
                      placeName: korean.name,
                    },
                  ]
                : []),
              ...(decoy
                ? [
                    {
                      friendId: 'z',
                      friendName: 'Zara',
                      candidateId: decoy.id,
                      tags: [],
                      inGroup: false,
                      placeName: decoy.name,
                    },
                  ]
                : []),
            ],
            groupInterests: [],
            ownInterests: [],
          };
        },
      }),
      { unattended: true },
    )) as PlanResult;
    expect(asked.length).toBeGreaterThan(0);
    const korean = r.plan.stops[0]!;
    expect(korean.candidate.name).not.toMatch(/Yuhua/);
    const text = korean.reasons.map((x) => x.text).join(' | ');
    expect(korean.reasons[0]!.type).toBe('friend_hearted');
    expect(text).toMatch(/Zara/);
    expect(text).not.toMatch(/hidden/);
    expect(korean.reasons.length).toBeLessThanOrEqual(2);
  });
});
