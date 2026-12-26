import type { PlanStop, PlanSuggestion } from '@/lib/backend';

import { atSgTime, changeLines, describeSuggestion, needed, parseTime, timeText } from './timeline';

const stop: PlanStop = {
  id: 's1',
  position: 1,
  startsAt: '2026-12-12T06:00:00Z', // 2pm SG
  location: { placeId: null, name: 'Jurong Lake Gardens', address: null, lat: null, lng: null },
  note: 'Bring water',
  meta: null,
};
const sg = (over: Partial<PlanSuggestion>): PlanSuggestion => ({
  id: 'x',
  kind: 'edit',
  stopId: 's1',
  proposed: null,
  note: null,
  status: 'open',
  authorName: 'Wei Ling',
  isMine: false,
  agree: 1,
  disagree: 0,
  myVote: null,
  createdAt: '2026-12-07T00:00:00Z',
  ...over,
});

describe('timeline helpers', () => {
  it('needs more than half', () => {
    expect([1, 2, 3, 4, 5].map(needed)).toEqual([1, 2, 2, 3, 3]);
  });

  it('shows edits as before and after', () => {
    const lines = changeLines({ startsAt: '2026-12-12T07:00:00Z', note: null }, stop);
    expect(lines).toEqual([
      { field: 'Time', from: 'Sat 12 Dec · 2:00 PM', to: 'Sat 12 Dec · 3:00 PM' },
      { field: 'Note', from: 'Bring water', to: null },
    ]);
  });

  it('describes suggestions in one sentence', () => {
    expect(describeSuggestion(sg({ proposed: { startsAt: '2026-12-12T07:00:00Z' } }), [stop])).toBe(
      'Wei Ling suggests changing the time to 3:00 PM for Jurong Lake Gardens',
    );
    expect(describeSuggestion(sg({ kind: 'remove' }), [stop])).toBe(
      'Wei Ling suggests removing Jurong Lake Gardens',
    );
    expect(
      describeSuggestion(
        sg({
          kind: 'add',
          stopId: null,
          proposed: {
            startsAt: '2026-12-12T11:00:00Z',
            location: { placeId: null, name: 'Prata place', address: null, lat: null, lng: null },
          },
        }),
        [stop],
      ),
    ).toBe('Wei Ling suggests adding Prata place at 7:00 PM');
  });

  it('parses the ways people type times', () => {
    expect(parseTime('19:30')).toBe(19 * 60 + 30);
    expect(parseTime('7:30pm')).toBe(19 * 60 + 30);
    expect(parseTime('7pm')).toBe(19 * 60);
    expect(parseTime('730pm')).toBe(19 * 60 + 30);
    expect(parseTime('12am')).toBe(0);
    expect(parseTime('12pm')).toBe(12 * 60);
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('13pm')).toBeNull();
    expect(parseTime('soon')).toBeNull();
  });

  it('round-trips Singapore times', () => {
    const at = atSgTime(new Date('2026-12-12T02:00:00Z'), 19 * 60 + 30);
    expect(at.toISOString()).toBe('2026-12-12T11:30:00.000Z');
    expect(timeText(at.toISOString())).toBe('19:30');
  });
});
