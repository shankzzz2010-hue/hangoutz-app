import type { FriendPlan } from '@/lib/backend';

import { templateParams } from './template';

const plan = (stops: FriendPlan['stops']): FriendPlan => ({
  id: 'p',
  title: 'Gardens, then supper',
  startsAt: null,
  createdAt: '2026-12-18T00:00:00Z',
  creator: { id: 'u', displayName: 'Aisha', avatarUrl: null },
  stops,
  participants: 2,
});

it('a template keeps only catalogue places, in order', () => {
  expect(
    templateParams(
      plan([
        { name: 'Gardens', placeId: 'a' },
        { name: 'A friend’s flat', placeId: null },
        { name: 'Lau Pa Sat', placeId: 'b' },
      ]),
    ),
  ).toEqual({ template: 'a,b', title: 'Gardens, then supper' });
});

it('a plan with no catalogue places gives no template', () => {
  expect(templateParams(plan([{ name: 'Somewhere', placeId: null }]))).toBeNull();
});
