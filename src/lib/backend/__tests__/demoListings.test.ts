import { createDemoBackend, DEMO_CODE, SAMPLE_IMAGE_CREDIT } from '../demo';
import demoContent from '../demoContent.json';

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}

describe('demo listings', () => {
  it('browses exactly the real snapshot; SAMPLE listings stay labelled and off the feed', async () => {
    const b = createDemoBackend(() => null);
    const list = await b.listings.list();
    const real = new Set(demoContent.listings.map((l) => l.id));
    // Ideas in the demo looks like the live app: the real listings and nothing else.
    expect(list.map((l) => l.id).sort()).toEqual([...real].sort());
    const sample = await b.listings.get('5a000000-0000-4000-8000-000000000001');
    expect(sample).toBeTruthy();
    for (const l of [...list, sample!]) {
      expect(l.organiserVerified).toBe(false);
      if (real.has(l.id)) {
        // A real listing from the live app: never marked or treated as a sample.
        expect(l.isSample).toBe(false);
        expect(l.title.startsWith('SAMPLE')).toBe(false);
      } else {
        // Everything else is made up for the demo and must say so.
        expect(l.title.startsWith('SAMPLE · ')).toBe(true);
        expect(l.isSample).toBe(true);
      }
    }
  });

  it('real demo places and listings carry a photo credit for every photo', async () => {
    const b = createDemoBackend(() => null);
    const places = (await b.places.list()).filter((p) => p.photoUrl);
    // Only a photo of that very place shows, credited, and never the same one twice (ADR-075).
    expect(places.length).toBeGreaterThan(200);
    expect(new Set(places.map((p) => p.photoUrl)).size).toBe(places.length);
    for (const p of places) {
      expect(p.photoCredit && p.photoSourceUrl).toBeTruthy();
      expect(p.photoRepresentative).toBe(false);
    }
    for (const l of await b.listings.list()) {
      if (!l.imageUrl) continue;
      // Real photos link their source; SAMPLE ones are abstract placeholders and say so.
      if (l.isSample) expect(l.imageCredit).toBe(SAMPLE_IMAGE_CREDIT);
      else expect(l.imageCredit && l.imageSourceUrl).toBeTruthy();
    }
  });

  it('opening a registration link records link opened, never registered', async () => {
    const b = await signedIn();
    const [l] = await b.listings.list();
    await b.listings.setState(l!.id, 'saved');
    expect(await b.listings.openedRegistration(l!.id)).toBe('link_opened');
    expect((await b.listings.myActivity()).get(l!.id)?.state).toBe('link_opened');

    await b.listings.setState(l!.id, 'registered');
    expect(await b.listings.openedRegistration(l!.id)).toBe('registered');
    expect((await b.listings.myActivity()).get(l!.id)?.state).toBe('registered');
  });

  it('keeps tracker details when the state changes, and removes on null', async () => {
    const b = await signedIn();
    const [, l] = await b.listings.list();
    await b.listings.setState(l!.id, 'interested');
    await b.listings.updateTracker(l!.id, { reminders: false, note: '  bring gloves ' });
    await b.listings.setState(l!.id, 'applied');
    const a = (await b.listings.myActivity()).get(l!.id);
    expect(a).toMatchObject({ state: 'applied', reminders: false, note: 'bring gloves' });
    await b.listings.setState(l!.id, null);
    expect((await b.listings.myActivity()).has(l!.id)).toBe(false);
  });

  it('refuses unknown listings and over-long notes', async () => {
    const b = await signedIn();
    await expect(b.listings.setState('nope', 'saved')).rejects.toThrow('Listing not found');
    const [l] = await b.listings.list();
    await b.listings.setState(l!.id, 'saved');
    await expect(b.listings.updateTracker(l!.id, { note: 'x'.repeat(501) })).rejects.toThrow(
      /up to 500/,
    );
  });

  it("shows friends' interest only for friends who share, never strangers", async () => {
    const b = await signedIn();
    const list = await b.listings.list();
    const countdown = list.find((l) => l.title === 'ONE Countdown')!;
    const orchard = list.find((l) => l.title === 'Christmas on A Great Street (Orchard Road)')!;
    const got = await b.listings.friendsInterested([countdown.id, orchard.id]);
    // Megan keeps her listings private, so only Cheryl and Jeriel show.
    expect(
      got
        .get(countdown.id)
        ?.map((f) => f.displayName)
        .sort(),
    ).toEqual(['Cheryl', 'Jeriel']);
    // Priya is not a friend.
    expect(got.has(orchard.id)).toBe(false);
    await b.auth.signOut();
    expect((await b.listings.friendsInterested([countdown.id])).size).toBe(0);
  });

  it('shares a listing to a group list once, and only the sharer or owner removes it', async () => {
    const b = await signedIn();
    const [l] = await b.listings.list();
    const [g] = await b.groups.list();
    const before = (await b.groups.listings(g!.id)).length;
    await b.groups.shareListing(g!.id, l!.id, ' this one? ');
    await b.groups.shareListing(g!.id, l!.id);
    const after = await b.groups.listings(g!.id);
    expect(after).toHaveLength(before + 1);
    expect(after[0]).toMatchObject({ listingId: l!.id, addedByMe: true, note: 'this one?' });
    await b.groups.unshareListing(g!.id, l!.id);
    expect(await b.groups.listings(g!.id)).toHaveLength(before);
    await expect(b.groups.listings('group-nope')).rejects.toThrow('Group not found');
  });
});

describe('demo mutual hearts', () => {
  it('every friend shares at least one heart with you', async () => {
    const b = createDemoBackend(() => null);
    await b.auth.verifyCode('you@example.com', DEMO_CODE);
    const mine = await b.places.myHearts();
    const { friends } = await b.friends.overview();
    const theirs = await b.places.friendHearts();
    expect(friends.length).toBeGreaterThan(2);
    for (const f of friends) {
      const mutual = [...theirs].filter(
        ([placeId, people]) => mine.has(placeId) && people.some((p) => p.id === f.id),
      );
      expect(mutual.length).toBeGreaterThan(0);
    }
  });
});
