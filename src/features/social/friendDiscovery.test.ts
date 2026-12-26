import type { Place } from '@/lib/backend';

import { friendDiscovery } from './friendDiscovery';

const place = (id: string, kind: string, photo = false) =>
  ({ id, name: id, kind, photoUrl: photo ? `${id}.jpg` : null }) as unknown as Place;

const PLACES = [
  place('hawker1', 'hawker'),
  place('hawker2', 'hawker'),
  place('hawker3', 'hawker', true),
  place('park1', 'park'),
  place('park2', 'park'),
  place('museum1', 'museum'),
];

describe('friendDiscovery', () => {
  it('splits both-hearted from theirs only', () => {
    const r = friendDiscovery(PLACES, new Set(['hawker1']), ['hawker1', 'park1']);
    expect(r.both.map((p) => p.id)).toEqual(['hawker1']);
    expect(r.theirs.map((p) => p.id)).toEqual(['park1']);
  });

  it('suggests only topics both people have hearts in, never already-hearted places', () => {
    const r = friendDiscovery(PLACES, new Set(['hawker1', 'museum1']), ['hawker2', 'park1']);
    expect(r.topics.map((t) => t.key)).toEqual(['food']);
    expect(r.similar.map((p) => p.id)).toEqual(['hawker3']);
  });

  it('ignores ids that are not in the catalogue and returns nothing for no overlap', () => {
    const r = friendDiscovery(PLACES, new Set(['museum1']), ['gone', 'park1']);
    expect(r.theirs.map((p) => p.id)).toEqual(['park1']);
    expect(r.topics).toEqual([]);
    expect(r.similar).toEqual([]);
  });
});
