import { COMMUNITY_CLUBS, SAMPLE_ORGANISATIONS, type ListingSubmission } from '@kaki/shared';

import { PLANNING_AREAS } from '@/features/map/planningAreas';
import { clubNeighbourhoods } from '@/features/organisations/directory';

import { createDemoBackend, DEMO_CODE } from '../demo';

const BEACH = '5a000000-0000-4000-8000-000000000001';
const YOUTH_CORPS = SAMPLE_ORGANISATIONS.find((o) => o.slug === 'sample-youth-corps-singapore')!.id;

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  await b.auth.deleteAccount();
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}

describe('demo organisation discovery (ADR-039)', () => {
  it('lists sample organisations first by rank, never verified, with real counts', async () => {
    const b = await signedIn();
    const dir = await b.organisations.directory();
    expect(dir.slice(0, 3).map((o) => o.name)).toEqual([
      'SAMPLE · National Youth Council',
      'SAMPLE · Youth Corps Singapore',
      'SAMPLE · EduHopeSG',
    ]);
    expect(dir.every((o) => !o.verified && o.logoUrl === null)).toBe(true);
    const yc = dir.find((o) => o.id === YOUTH_CORPS)!;
    const links = await b.organisations.links(YOUTH_CORPS);
    const listings = await b.listings.list();
    expect(yc.openCount).toBeLessThanOrEqual(new Set(links.map((l) => l.listingId)).size);
    expect(yc.openCount).toBeGreaterThan(0);
    expect(listings.length).toBeGreaterThan(0);
  });

  it('puts every community club in a real planning area, several per area allowed', async () => {
    const b = await signedIn();
    const clubs = (await b.organisations.directory()).filter((o) => o.kind === 'community_club');
    const names = new Set(PLANNING_AREAS.map((a) => a.name));
    expect(clubs.every((c) => c.planningArea && names.has(c.planningArea) && c.region)).toBe(true);
    expect(
      clubs.filter((c) => c.planningArea === 'Bukit Batok' && c.isSample).map((c) => c.name),
    ).toEqual(['SAMPLE · Bukit Batok CC', 'SAMPLE · Bukit Batok East CC']);
  });

  it('lists every real Community Club from open data, unverified and with no invented details (ADR-040)', async () => {
    const b = await signedIn();
    const real = (await b.organisations.directory()).filter((o) => o.dataSource === 'pa_open_data');
    expect(real).toHaveLength(COMMUNITY_CLUBS.length);
    expect(
      real.every(
        (o) =>
          o.kind === 'community_club' &&
          !o.isSample &&
          !o.verified &&
          o.description === null &&
          o.logoUrl === null &&
          o.location &&
          o.address &&
          o.openCount === 0,
      ),
    ).toBe(true);
    const hoods = clubNeighbourhoods(await b.organisations.directory(), 'ang mo kio');
    expect(hoods.map((h) => h.area)).toEqual(['Ang Mo Kio']);
    expect(hoods[0]!.clubs.length).toBeGreaterThan(1);
    const byName = clubNeighbourhoods(await b.organisations.directory(), 'cheng san');
    expect(byName.flatMap((h) => h.clubs.map((c) => c.name))).toEqual(['Cheng San CC']);
    const bb = clubNeighbourhoods(await b.organisations.directory()).find(
      (h) => h.area === 'Bukit Batok',
    )!;
    expect(bb.clubs.at(-1)!.isSample).toBe(true);
  });

  it('keeps one listing with several organisations, each with its relation', async () => {
    const b = await signedIn();
    expect((await b.listings.get(BEACH))?.isSample).toBe(true);
    const orgs = await b.organisations.forListing(BEACH);
    expect(orgs.map((o) => [o.organisation.name, o.relation])).toEqual([
      ['SAMPLE · Youth Corps Singapore', 'supported_by'],
      ['SAMPLE · Bukit Batok CC', 'promoted_by'],
    ]);
    expect(orgs.every((o) => o.organisation.isSample && !o.confirmed)).toBe(true);
  });

  it('distinguishes organising from supporting on an organisation', async () => {
    const b = await signedIn();
    const rel = (await b.organisations.links(YOUTH_CORPS)).map((l) => l.relation).sort();
    expect(rel).toEqual(['organiser', 'partner', 'supported_by']);
  });

  it('links a listing posted for your organisation as its organiser, visible to you only', async () => {
    const b = await signedIn();
    const { id: org } = await b.organisations.request({
      name: 'Shore Crew',
      kind: 'community_group',
      description: null,
      websiteUrl: null,
      area: null,
    });
    const sub: ListingSubmission = {
      type: 'volunteering',
      title: 'Shore clean-up',
      category: 'environment',
      description: 'Gloves and bags provided.',
      organiserName: 'Shore Crew',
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
      organisationId: org,
    };
    const { id } = await b.listings.submit(sub);
    expect(await b.organisations.links(org)).toEqual([
      { listingId: id, relation: 'organiser', confirmed: true },
    ]);
    expect((await b.organisations.directory()).some((o) => o.id === org)).toBe(false);
  });

  it('refuses to self-register a community club', async () => {
    const b = await signedIn();
    await expect(
      b.organisations.request({
        name: 'My CC',
        kind: 'community_club' as never,
        description: null,
        websiteUrl: null,
        area: null,
      }),
    ).rejects.toThrow();
  });
});
