import type { PlanDetail } from '@/lib/backend';

import { savedHangoutPeople, savedHangoutStops, sgClock, stopNote } from './savedHangout';

const stop = (
  id: string,
  position: number,
  startsAt: string | null,
  note: string | null = null,
) => ({
  id,
  position,
  startsAt,
  note,
  meta: null,
  location: { placeId: null, name: `Stop ${id}`, address: null, lat: 1.3, lng: 103.8 },
});

describe('saved plans in the hangout layout', () => {
  it('uses stored lengths and costs, and never calls the gap to the next stop travel', () => {
    const plan = {
      stops: [
        stop('b', 1, '2027-01-09T08:00:00Z'),
        stop('a', 0, '2027-01-09T06:00:00Z', 'For bowling · 90 min · $10 · fun'),
      ],
      collab: {
        stopExtras: {
          a: {
            durationMinutes: 90,
            costPerPerson: 10,
            costUnverified: true,
            alternatives: [],
            listingId: null,
            origin: 'ranker' as const,
          },
        },
      },
    } as unknown as Pick<PlanDetail, 'stops' | 'collab'>;
    const [a, b] = savedHangoutStops(plan, [], []);
    expect(a?.name).toBe('Stop a');
    expect(a?.start).toBe(sgClock('2027-01-09T06:00:00Z'));
    expect(a?.start).toBe('14:00');
    expect(a?.durationMinutes).toBe(90);
    expect(a?.travelToNextMinutes).toBeNull();
    expect(a?.gapToNextMinutes).toBe(30);
    expect(a?.activity).toBe('bowling');
    expect(a?.cost).toEqual({ min: 10, max: 10, verified: false });
    // No stored details: cost unknown (never guessed), an hour long, nothing after it.
    expect(b?.cost).toBeNull();
    expect(b?.durationMinutes).toBe(60);
    expect(b?.travelToNextMinutes).toBeNull();
    expect(b?.gapToNextMinutes).toBeNull();
  });

  it('reads back the length and price an AI plan saved, not the gap to the next stop', () => {
    const meal = stopNote('meal', 75, { min: 15, max: 35, verified: false });
    const plan = {
      stops: [
        stop('a', 0, '2027-01-09T04:00:00Z', meal),
        stop('b', 1, '2027-01-09T10:30:00Z', stopNote('activity', 90, null)),
      ],
      collab: { stopExtras: {} },
    } as unknown as Pick<PlanDetail, 'stops' | 'collab'>;
    const [a, b] = savedHangoutStops(plan, [], []);
    expect(a).toMatchObject({ durationMinutes: 75, food: true, cost: { min: 15, max: 35 } });
    expect(b).toMatchObject({ durationMinutes: 90, food: false, cost: null });
  });

  it('lists the organiser first and shows answers by name', () => {
    const people = savedHangoutPeople({
      creatorName: 'Ana',
      members: [
        { id: '2', displayName: 'Ben', username: 'ben', avatarUrl: null },
        { id: '1', displayName: 'Ana', username: 'ana', avatarUrl: null },
        { id: '3', displayName: 'Cy', username: 'cy', avatarUrl: null },
      ],
      responses: [{ name: 'Ben', value: 'yes', at: '', isMe: false, isGuest: false }],
    } as unknown as Pick<PlanDetail, 'members' | 'responses' | 'creatorName'>);
    expect(people.map((p) => [p.name, p.state])).toEqual([
      ['Ana', 'Organiser'],
      ['Ben', 'Going'],
      ['Cy', 'No answer yet'],
    ]);
  });
});
