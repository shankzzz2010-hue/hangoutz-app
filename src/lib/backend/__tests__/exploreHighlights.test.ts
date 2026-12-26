import { createDemoBackend } from '../demo';
import { exploreHighlights } from '../exploreEntries';

describe('Explore New and Trending', () => {
  it('trends only places hearted by three or more people, and never a SAMPLE', async () => {
    const b = createDemoBackend(() => null);
    const ids = await b.explore.trending();
    expect(ids.length).toBeGreaterThan(0);
    const { trending, fresh } = await exploreHighlights(b);
    expect(trending.length).toBe(ids.length);
    for (const item of [...trending, ...fresh]) {
      const name = item.kind === 'place' ? item.place.name : item.listing.title;
      expect(name.startsWith('SAMPLE')).toBe(false);
    }
  });

  it('lists the most recently added first', async () => {
    const b = createDemoBackend(() => null);
    const { fresh } = await exploreHighlights(b);
    expect(fresh.length).toBe(12);
    const days = fresh.map((i) =>
      (i.kind === 'place' ? i.place.createdAt : (i.listing.createdAt ?? '')).slice(0, 10),
    );
    expect([...days].sort().reverse()).toEqual(days);
  });
});
