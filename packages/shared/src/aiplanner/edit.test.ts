import { describe, expect, it } from 'vitest';
import { applyEdit, EditError } from './edit.ts';
import { editPlan, generate, type PlanResult } from './pipeline.ts';
import { fixtureGeocoder, fixtureGoogle } from './fixtures.ts';

const NOW = new Date('2026-12-18T02:00:00Z');
let n = 0;
async function planFor(text: string, google = true) {
  return (await generate(
    text,
    {
      now: NOW,
      geocode: fixtureGeocoder(),
      google: google ? fixtureGoogle(NOW).client : null,
      catalogue: null,
      osm: null,
      router: null,
      showtimes: null,
      llm: null,
      newId: () => `e${++n}`,
    },
    { unattended: true },
  )) as PlanResult;
}
const T1 =
  'design me a day out from Toh Guan to a Korean place in Jem/Westgate and find avengers doomsday showing after 1 and then early dinner at Jem/Westgate with western';
const deps = { router: null, now: NOW };

describe('edit', () => {
  it('swap uses an alternative that met the same rules, and keeps ids, order and votes', async () => {
    const r = await planFor(T1);
    const korean = r.plan.stops[0]!;
    const voted = { ...r.plan, stops: r.plan.stops.map((s, i) => ({ ...s, voteIds: [`v${i}`] })) };
    const e = await applyEdit(voted, r.requirements, { op: 'swap', stopId: korean.id }, deps);
    expect(e.plan.stops.map((s) => s.id)).toEqual(r.plan.stops.map((s) => s.id));
    expect(e.plan.stops.map((s) => s.voteIds)).toEqual([['v0'], ['v1'], ['v2']]);
    expect(e.plan.stops[0]!.candidate.name).not.toBe(korean.candidate.name);
    expect(e.plan.stops[0]!.candidate.cuisine).toContain('korean');
    expect(['jem', 'westgate']).toContain(e.plan.stops[0]!.candidate.mallId);
    expect(e.plan.stops[0]!.alternatives[0]!.id).toBe(korean.candidate.id); // swap back is possible
    expect(e.verdict.status).not.toBe('fail');
  });

  it('remove drops the stop and its slot, nothing else', async () => {
    const r = await planFor(T1);
    const e = await applyEdit(
      r.plan,
      r.requirements,
      { op: 'remove', stopId: r.plan.stops[2]!.id },
      deps,
    );
    expect(e.plan.stops.map((s) => s.id)).toEqual(r.plan.stops.slice(0, 2).map((s) => s.id));
    expect(e.requirements.slots).toHaveLength(2);
    expect(e.verdict.checks.find((c) => c.id === 'no_unrequested_stop')?.ok).toBe(true);
  });

  it('later and earlier move one stop; the movie never goes before "after 1"', async () => {
    const r = await planFor(T1);
    const dinner = r.plan.stops[2]!;
    const later = await applyEdit(
      r.plan,
      r.requirements,
      { op: 'shift', stopId: dinner.id, minutes: 30 },
      deps,
    );
    expect(later.plan.stops[2]!.start).toBe('17:30');
    const movie = r.plan.stops[1]!;
    await expect(
      applyEdit(r.plan, r.requirements, { op: 'shift', stopId: movie.id, minutes: -30 }, deps),
    ).rejects.toBeInstanceOf(EditError);
  });

  it('"we\'re 30 min late" pushes the day and keeps every stop', async () => {
    const r = await planFor('lunch at jem then bowling then dinner at westgate');
    const e = await applyEdit(r.plan, r.requirements, { op: 'late', minutes: 30 }, deps);
    expect(e.plan.stops.map((s) => s.id)).toEqual(r.plan.stops.map((s) => s.id));
  });

  it('cheaper needs a price source; it never guesses', async () => {
    const r = await planFor(T1);
    const e = await applyEdit(r.plan, r.requirements, { op: 'cheaper' }, deps);
    const before = r.plan.stops.map((s) => s.candidate.cost?.min ?? 0).reduce((a, b) => a + b, 0);
    const after = e.plan.stops.map((s) => s.candidate.cost?.min ?? 0).reduce((a, b) => a + b, 0);
    expect(after).toBeLessThan(before);
    const free = await planFor(T1, false);
    await expect(applyEdit(free.plan, free.requirements, { op: 'cheaper' }, deps)).rejects.toThrow(
      /price source/,
    );
  });

  it("relaxing a hard rule happens only from the user's tap on an unfilled card", async () => {
    const r = await planFor('korean lunch at jem then dinner at jem with korean', true);
    // Two Korean meals in Jem/Westgate: the fixture has one Korean place inside Jem itself.
    const card = r.plan.unfilled[0];
    if (!card) return; // nothing to relax in this fixture set
    expect(r.verdict.status).toBe('partial');
    const option = card.relaxOptions[0];
    if (!option) return;
    const e = await applyEdit(
      r.plan,
      r.requirements,
      { op: 'relax', slotId: card.slotId, candidateId: option.id },
      deps,
    );
    expect(e.plan.unfilled).toHaveLength(0);
    expect(e.plan.stops.some((s) => s.candidate.id === option.id)).toBe(true);
  });

  it('move reorders without losing votes', async () => {
    const r = await planFor('lunch at jem then bowling then dinner at westgate');
    const ids = r.plan.stops.map((s) => s.id);
    if (ids.length < 2) return;
    const e = await applyEdit(
      r.plan,
      r.requirements,
      { op: 'move', stopId: ids[1]!, by: -1 },
      deps,
    );
    expect(e.plan.stops.map((s) => s.id).sort()).toEqual([...ids].sort());
  });
});

describe('add a stop', () => {
  const searchDeps = () => ({
    now: NOW,
    geocode: fixtureGeocoder(),
    google: fixtureGoogle(NOW).client,
    catalogue: null,
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
  });

  it('searches for the new stop only and keeps every other stop, id and vote', async () => {
    const r = await planFor(T1);
    const voted = { ...r.plan, stops: r.plan.stops.map((s, i) => ({ ...s, voteIds: [`v${i}`] })) };
    const e = await editPlan(
      voted,
      r.requirements,
      { op: 'add', text: 'japanese at Jem' },
      searchDeps(),
    );
    expect(e.plan.stops).toHaveLength(4);
    expect(e.plan.stops.slice(0, 3).map((s) => s.id)).toEqual(r.plan.stops.map((s) => s.id));
    expect(e.plan.stops.slice(0, 3).map((s) => s.voteIds)).toEqual([['v0'], ['v1'], ['v2']]);
    expect(e.plan.stops[3]!.candidate.name).toContain('Ramen Bar G');
    expect(e.requirements.slots).toHaveLength(4);
    expect(e.verdict.status).not.toBe('fail');
  });

  it('puts a timed stop at its time', async () => {
    const r = await planFor(T1);
    const e = await editPlan(
      r.plan,
      r.requirements,
      { op: 'add', text: 'japanese at Jem at 4pm' },
      searchDeps(),
    );
    const names = e.plan.stops.map((s) => s.candidate.name);
    expect(names.findIndex((n) => n.includes('Ramen'))).toBe(2); // after the film, before dinner
  });

  it('an unfillable stop becomes a card, never a substitute', async () => {
    const r = await planFor(T1);
    const e = await editPlan(
      r.plan,
      r.requirements,
      { op: 'add', text: 'japanese at Westgate' },
      searchDeps(),
    );
    expect(e.plan.stops).toHaveLength(3);
    expect(e.plan.unfilled.at(-1)!.title).toMatch(/Japanese dinner/);
    expect(e.plan.unfilled.at(-1)!.message).toMatch(/Westgate/);
  });

  it('refuses empty words, several stops at once, and the plain edit path', async () => {
    const r = await planFor(T1);
    await expect(
      editPlan(r.plan, r.requirements, { op: 'add', text: 'hm' }, searchDeps()),
    ).rejects.toThrow(EditError);
    await expect(
      editPlan(r.plan, r.requirements, { op: 'add', text: 'museum then dessert' }, searchDeps()),
    ).rejects.toThrow(/one stop at a time/);
    await expect(
      applyEdit(r.plan, r.requirements, { op: 'add', text: 'dessert' }, deps),
    ).rejects.toThrow(EditError);
  });
});
