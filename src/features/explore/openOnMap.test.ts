import type { Place } from '@/lib/backend';

import { mayShow } from './openOnMap';

jest.mock('@/lib/backend', () => ({ backend: {} }));

const place = (id: string, name: string, openKinds: string[] = [], lat = 1.3) =>
  ({ id, name, openKinds, lat, lng: 103.8 }) as unknown as Place;

test('adds only what we do not hold, and nothing for adults only', () => {
  const ours = [place('a', 'Dignity Kitchen')];
  const found = [
    place('a', 'Dignity Kitchen'),
    place('b', 'dignity kitchen!'),
    place('c', 'Dignity Kitchen', [], 1.4),
    place('d', 'Quiet Corner', ['bar']),
    place('e', 'Big Night Club'),
    place('f', 'Salad Bar', ['restaurant']),
  ];
  expect(mayShow(found, ours).map((p) => p.id)).toEqual(['c', 'f']);
});
