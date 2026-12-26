import type { AiDraft } from '@/lib/backend';

import { useDraft } from './draftStore';
import { asSharedDay, keep, tidy, type KeptPlan } from './kept';

jest.mock('@/lib/backend', () => ({ backend: {}, isDemo: true }));

const cand = (over: object) => ({
  id: 'x', provider: 'google_places', providerId: 'ChIJsecretplaceid', name: 'Live Google Name', category: 'restaurant',
  lat: 1.33, lng: 103.74, address: '1 Google Street', cuisine: ['korean'], rating: 4.6, reviews: 900, hours: null, cost: null,
  mallId: null, prov: { source: 'google_places', status: 'verified' }, attribution: 'Google Maps', photoUrl: null, ...over,
}); // prettier-ignore
const draft = {
  source: 'server',
  requirements: { date: '2026-12-27', slots: [{ id: 's1', kind: 'meal', mealType: 'dinner', title: 'Korean food' }, { id: 's2', kind: 'activity', title: 'Run' }] },
  plan: {
    date: '2026-12-27', start: { label: '640501', lat: 1.3, lng: 103.7 },
    stops: [
      { id: 'a', slotId: 's1', kind: 'meal', start: '18:30', durationMinutes: 75, candidate: cand({}) },
      { id: 'b', slotId: 's2', kind: 'activity', start: '20:00', durationMinutes: 60, candidate: cand({ provider: 'catalogue', providerId: 'p1', name: 'Our Park', address: 'Our Road', scores: { final: 90 }, met: [], say: [] }) },
    ],
  },
} as unknown as AiDraft; // prettier-ignore
const asked = { steps: [{ what: 'Korean food', where: '' }], startTime: null, endTime: null, budget: null }; // prettier-ignore

describe('an unfinished plan', () => {
  it('keeps our words and Google’s id only, and never where anyone starts', () => {
    const k = keep('k1', draft, asked, true);
    const text = JSON.stringify(k);
    expect(text).not.toMatch(/Live Google Name|Google Street|4\.6|640501/);
    expect(k.stops[0]).toMatchObject({ kind: 'dinner', google: 'ChIJsecretplaceid', label: 'Korean food' }); // prettier-ignore
    expect(k.stops[1]!.candidate).toMatchObject({ name: 'Our Park' });
    expect(text).not.toMatch(/scores/);
    expect(k.stops[1]!.candidate!.rating).toBeNull();
    expect(k.begins).toBe('18:30');
    expect(asSharedDay(k).stops).toHaveLength(2);
    expect(JSON.stringify(asSharedDay(k))).not.toMatch(/label/);
  });
  it('is only the question while nothing is picked', () => {
    expect(keep('k1', draft, asked, false).stops).toEqual([]);
  });
  it('lets go of days long past, and keeps ten', () => {
    const one = (i: number, date: string) => ({ id: `${i}`, date, savedAt: `2026-12-26T00:00:${10 + i}Z` }) as KeptPlan; // prettier-ignore
    expect(tidy([one(1, '2026-12-01'), one(2, '2026-12-25')], '2026-12-26').map((k) => k.id)).toEqual(['2']); // prettier-ignore
    expect(tidy(Array.from({ length: 14 }, (_, i) => one(i, '2027-01-01')), '2026-12-26')).toHaveLength(10); // prettier-ignore
  });
});

describe('making another plan', () => {
  it('does not lose the one before it', () => {
    const st = useDraft.getState();
    st.begin(draft, 'first');
    st.swipe([{ stopId: 'a', candidateId: 'x', yes: true }]);
    st.goTo(1);
    st.begin(draft, 'second');
    expect(useDraft.getState().swipes).toEqual([]);
    expect(useDraft.getState().resume('first')).toBe(true);
    expect(useDraft.getState()).toMatchObject({ keptId: 'first', step: 1 });
    expect(useDraft.getState().swipes).toHaveLength(1);
    expect(useDraft.getState().resume('never')).toBe(false);
  });
});
