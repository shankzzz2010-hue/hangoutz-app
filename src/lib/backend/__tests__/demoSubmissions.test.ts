import type { ListingSubmission } from '@kaki/shared';

import { createDemoBackend, DEMO_CODE } from '../demo';

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}

const workshop: ListingSubmission = {
  type: 'workshop',
  title: 'Screen printing basics',
  category: 'arts_culture',
  description: 'Learn to print a tote bag. Materials provided.',
  organiserName: 'Print Collective',
  isOnline: false,
  locationName: 'Community studio',
  address: null,
  area: 'Rochor',
  lat: 1.3052,
  lng: 103.8556,
  startsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  endsAt: null,
  registrationDeadline: null,
  priceType: 'free',
  priceMin: null,
  registrationUrl: 'https://example.org/signup',
  sourceUrl: null,
  minimumAge: null,
};

describe('demo submissions', () => {
  it('a submission waits for review, is only yours, and stays out of the feed', async () => {
    const b = await signedIn();
    const { id } = await b.listings.submit(workshop);
    const mine = await b.listings.mySubmissions();
    expect(mine).toEqual([expect.objectContaining({ id, status: 'pending', type: 'workshop' })]);
    expect((await b.listings.get(id))?.status).toBe('pending');
    expect((await b.listings.get(id))?.sourceType).toBe('community');
    expect((await b.listings.list()).some((l) => l.id === id)).toBe(false);

    await b.auth.signOut();
    expect(await b.listings.get(id)).toBeNull();
  });

  it('validates input and limits pending submissions to 5', async () => {
    const b = await signedIn();
    // The demo store persists between tests: start from none.
    for (const s of await b.listings.mySubmissions()) await b.listings.withdraw(s.id);
    await expect(
      b.listings.submit({ ...workshop, registrationUrl: 'http://x.org' }),
    ).rejects.toThrow();
    for (let i = 0; i < 5; i++) await b.listings.submit({ ...workshop, title: `Workshop ${i}` });
    await expect(b.listings.submit(workshop)).rejects.toThrow(/waiting for review/);
    const [first] = await b.listings.mySubmissions();
    await b.listings.withdraw(first!.id);
    expect(await b.listings.mySubmissions()).toHaveLength(4);
    await expect(b.listings.submit(workshop)).resolves.toHaveProperty('id');
  });
});
