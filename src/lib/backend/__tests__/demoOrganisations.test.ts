import type { ListingSubmission } from '@kaki/shared';

import { createDemoBackend, DEMO_CODE } from '../demo';

const BEACH = '5a000000-0000-4000-8000-000000000001';

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  await b.auth.deleteAccount();
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}

const listing: ListingSubmission = {
  type: 'volunteering',
  title: 'Beach clean-up crew',
  category: 'environment',
  description: 'Every first Sunday, gloves and bags provided.',
  organiserName: 'ignored when posting for an organisation',
  isOnline: true,
  locationName: null,
  address: null,
  area: null,
  lat: null,
  lng: null,
  startsAt: '2027-01-03T01:00:00+08:00',
  endsAt: null,
  registrationDeadline: null,
  priceType: 'free',
  priceMin: null,
  registrationUrl: 'https://example.org/crew',
  sourceUrl: null,
  minimumAge: null,
};

describe('demo organisations and listing reports', () => {
  it('registers an organisation for review and posts for it, unverified', async () => {
    const b = await signedIn();
    const { id } = await b.organisations.request({
      name: 'Bishan Beach Crew',
      kind: 'community_group',
      description: null,
      websiteUrl: null,
      area: 'Bishan',
    });
    const mine = await b.organisations.mine();
    expect(mine).toEqual([
      expect.objectContaining({ id, status: 'pending', role: 'owner', verified: false }),
    ]);
    expect((await b.organisations.get(id))?.name).toBe('Bishan Beach Crew');
    await expect(
      b.organisations.request({
        name: 'bishan beach crew',
        kind: 'other',
        description: null,
        websiteUrl: null,
        area: null,
      }),
    ).rejects.toThrow('already registered');

    const sub = await b.listings.submit({
      ...listing,
      organisationId: id,
      organiserName: 'Bishan Beach Crew',
    });
    const got = await b.listings.get(sub.id);
    expect(got).toMatchObject({
      sourceType: 'organiser',
      organisationId: id,
      organiserVerified: false,
    });
    await expect(b.listings.submit({ ...listing, organisationId: 'org-not-mine' })).rejects.toThrow(
      'Only members',
    );
  });

  it('accepts one report per listing per person', async () => {
    const b = await signedIn();
    await b.listings.report(BEACH, 'wrong_info', 'Date changed');
    await expect(b.listings.report(BEACH, 'expired')).rejects.toThrow('already reported');
  });
});
