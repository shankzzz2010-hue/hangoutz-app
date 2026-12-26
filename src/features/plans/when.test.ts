import type { PlanListItem } from '@/lib/backend';

import { bucketPlans, currentPlans } from './when';

const plan = (id: string, startsAt: string | null): PlanListItem => ({
  id,
  title: id,
  coverPlaceId: null,
  host: null,
  shareCode: id,
  startsAt,
  voteDeadline: null,
  status: 'voting',
  isCreator: true,
  createdAt: '2026-12-01T00:00:00Z',
  stopCount: 1,
  firstStopName: null,
  yesCount: 0,
  myResponse: null,
  yesTimes: [],
  kind: 'scheduled',
  archivedAt: null,
  interestedCount: 0,
  maybeCount: 0,
  noCount: 0,
  peopleCount: 1,
});

// 9 Dec 2026, 3pm Singapore time.
const NOW = Date.parse('2026-12-09T07:00:00Z');

describe('bucketPlans', () => {
  const list = [
    plan('lastWeek', '2026-12-02T11:00:00Z'),
    plan('yesterdayLate', '2026-12-08T15:30:00Z'), // 11.30pm on the 8th in Singapore
    plan('thisMorning', '2026-12-09T01:00:00Z'), // 9am today
    plan('tonight', '2026-12-09T12:00:00Z'), // 8pm today
    plan('nextWeek', '2026-12-16T11:00:00Z'),
    plan('undated', null),
  ];
  it('splits by Singapore day', () => {
    const b = bucketPlans(list, NOW);
    expect(b.today.map((p) => p.id)).toEqual(['thisMorning', 'tonight']);
    expect(b.upcoming.map((p) => p.id)).toEqual(['nextWeek', 'undated']);
    expect(b.past.map((p) => p.id)).toEqual(['yesterdayLate', 'lastWeek']);
  });
  it('current plans are today then upcoming', () => {
    expect(currentPlans(list, NOW).map((p) => p.id)).toEqual([
      'thisMorning',
      'tonight',
      'nextWeek',
      'undated',
    ]);
  });
});
