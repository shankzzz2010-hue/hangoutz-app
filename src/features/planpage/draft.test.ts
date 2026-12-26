import { aiPlanner } from '@kaki/shared';

import type { AiDraft } from '@/lib/backend';

import { draftPage, toSavedPlan } from './draftPage';
import { KEPT_VERSIONS, useDraft } from './draftStore';

const POSTAL = '529508';
const prov = { source: 'user_entered', status: 'user_entered', fetchedAt: '2026-12-26T00:00:00Z' };
const stop = (id: string, over: Record<string, unknown> = {}, more: Record<string, unknown> = {}) =>
  ({
    id,
    slotId: `slot-${id}`,
    kind: 'activity',
    start: id === 'a' ? '13:00' : '16:00',
    end: id === 'a' ? '14:30' : '17:00',
    durationMinutes: id === 'a' ? 90 : 60,
    reasons: [],
    candidate: {
      id: `google_places:${id}`,
      provider: 'google_places',
      providerId: `ChIJ-${id}`,
      name: `SECRET Google name ${id}`,
      address: `SECRET Google address ${id}`,
      lat: 1.3,
      lng: 103.8,
      category: 'activity',
      cuisine: [],
      tags: ['bowling_alley'],
      cost: { min: 12, max: 20, prov },
      photoUrl: null,
      attribution: 'Google Maps',
      ...over,
    },
    ...more,
  }) as unknown as aiPlanner.Stop;

const draft = (stops: aiPlanner.Stop[]): AiDraft =>
  ({
    source: 'server',
    requirements: {
      date: '2027-01-09',
      slots: [
        { id: 'slot-a', title: 'bowling', kind: 'activity' },
        { id: 'slot-b', title: 'beach', kind: 'activity' },
      ],
    },
    plan: {
      date: '2027-01-09',
      stops,
      legs: [],
      unfilled: [],
      notes: [],
      start: { label: 'Start', lat: 1.3456, lng: 103.9321, postal: POSTAL },
      forecast: null,
      movedFor: null,
    },
    verdict: { status: 'pass', checks: [] },
  }) as unknown as AiDraft;

describe('saving a draft', () => {
  it('never stores where they set off from, nor Google’s own words', () => {
    const saved = JSON.stringify(toSavedPlan(draft([stop('a'), stop('b')]), 'group-1'));
    for (const never of [POSTAL, '1.3456', '103.9321', 'SECRET', '"start"'])
      expect(saved).not.toContain(never);
    expect(saved).toContain('Bowling');
    expect(saved).toContain('ChIJ-a');
  });

  it('keeps our own places whole', () => {
    const own = stop('b', {
      id: 'catalogue:p1',
      provider: 'catalogue',
      providerId: 'p1',
      name: 'Changi Beach Park',
      address: 'Nicoll Drive',
    });
    const { plan } = toSavedPlan(draft([own]), null);
    expect(plan.stops[0]?.location).toMatchObject({ placeId: 'p1', name: 'Changi Beach Park' });
  });

  it('shows a postal code start only as Start', () => {
    const page = draftPage(draft([stop('a'), stop('b')]), '2027-01-05');
    expect(page.start?.label).toBe('Start');
    expect(JSON.stringify(page)).not.toContain(POSTAL);
    expect(page.stops.map((s) => s.minutes)).toEqual([90, 60]);
  });
});

describe('the draft on screen', () => {
  const s = () => useDraft.getState();
  beforeEach(() => s().clear());

  it('keeps the last three versions, and flips between them', () => {
    s().begin(draft([stop('a')]));
    for (const id of ['b', 'c', 'd']) s().another(draft([stop(id)]));
    expect(s().versions).toHaveLength(KEPT_VERSIONS);
    expect(s().at).toBe(KEPT_VERSIONS - 1);
    s().flip(0);
    expect(s().versions[s().at]?.plan.stops[0]?.id).toBe('b');
    // Everything shown is remembered, so "Try another version" never brings it back as new.
    expect(s().seen).toEqual(['a', 'b', 'c', 'd'].map((x) => `google_places:${x}`));
  });

  it('undoes a change, and forgets a kept stop that was removed', () => {
    s().begin(draft([stop('a'), stop('b')]));
    s().toggleLock('b');
    s().change(draft([stop('a')]));
    expect(s().lock).toEqual([]);
    s().back();
    expect(s().versions[0]?.plan.stops).toHaveLength(2);
    expect(s().undo).toEqual([]);
  });

  it('keeps their words for "Change what I asked", and forgets all of it when saved', () => {
    s().ask({
      steps: [{ what: 'bowling', where: '' }],
      from: POSTAL,
      others: [{ name: 'Ben', area: 'Tampines' }],
    });
    s().begin(draft([stop('a')]));
    expect(s().steps[0]?.what).toBe('bowling');
    s().clear();
    expect(JSON.stringify(s())).not.toContain(POSTAL);
    expect(JSON.stringify(s())).not.toContain('Tampines');
  });
});
