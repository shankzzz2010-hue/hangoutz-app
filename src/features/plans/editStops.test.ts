import type { EditableStop } from '@/lib/backend';
import { canEditPlan } from '@/lib/backend/planCollab';

import { moveStop, shiftTime } from './editStops';

const stop = (name: string, startsAt: string | null): EditableStop => ({
  startsAt,
  location: { placeId: null, name, address: null, lat: null, lng: null },
  note: null,
  durationMinutes: 60,
  costPerPerson: null,
  costUnverified: true,
  alternatives: [],
  listingId: null,
  origin: 'user',
});

describe('moveStop', () => {
  const day = [
    stop('A', '2026-12-19T06:00:00.000Z'),
    stop('B', '2026-12-19T07:30:00.000Z'),
    stop('C', '2026-12-19T09:00:00.000Z'),
  ];

  it('swaps stops but keeps the times in order', () => {
    const moved = moveStop(day, 2, -1);
    expect(moved.map((s) => s.location.name)).toEqual(['A', 'C', 'B']);
    expect(moved.map((s) => s.startsAt)).toEqual(day.map((s) => s.startsAt));
  });

  it('does nothing past either end', () => {
    expect(moveStop(day, 0, -1)).toBe(day);
    expect(moveStop(day, 2, 1)).toBe(day);
  });
});

describe('shiftTime', () => {
  it('moves by 15-minute steps and leaves "no time" alone', () => {
    expect(shiftTime('2026-12-19T06:00:00.000Z', 1)).toBe('2026-12-19T06:15:00.000Z');
    expect(shiftTime('2026-12-19T06:00:00.000Z', -2)).toBe('2026-12-19T05:30:00.000Z');
    expect(shiftTime(null, 1)).toBeNull();
  });
});

describe('canEditPlan (mirrors can_edit_plan)', () => {
  it.each([
    ['creator', false, 'voting', true],
    ['collaborator', false, 'locked', true],
    ['participant', false, 'voting', false],
    ['participant', true, 'voting', true],
    ['viewer', true, 'voting', false],
    ['creator', false, 'cancelled', false],
  ] as const)('%s, participants can edit %s, %s → %s', (role, open, status, expected) => {
    expect(canEditPlan(role, open, status)).toBe(expected);
  });
});
