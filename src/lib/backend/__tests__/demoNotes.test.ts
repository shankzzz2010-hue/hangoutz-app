import { createDemoBackend, DEMO_CODE } from '../demo';

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}

describe('demo status notes', () => {
  it('shows friends’ live notes, never your own or a stranger’s', async () => {
    const b = await signedIn();
    const notes = await b.notes.friends();
    const friendIds = new Set((await b.friends.overview()).friends.map((f) => f.id));
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n) => friendIds.has(n.userId))).toBe(true);
    expect(notes.every((n) => Date.parse(n.expiresAt) > Date.now())).toBe(true);
  });

  it('posts, replaces and clears your note, for 24 hours at most', async () => {
    const b = await signedIn();
    expect(await b.notes.mine()).toBeNull();
    await b.notes.post({ kind: 'hidden_gem', body: '  Quiet rooftop at sunset ' });
    await b.notes.post({ kind: 'good_value', body: '$3 kopi set' });
    const mine = await b.notes.mine();
    expect(mine).toMatchObject({ kind: 'good_value', body: '$3 kopi set' });
    expect(Date.parse(mine!.expiresAt) - Date.parse(mine!.createdAt)).toBe(24 * 3_600_000);
    await expect(b.notes.post({ kind: 'tip', body: 'x'.repeat(61) })).rejects.toThrow();
    await b.notes.clear();
    expect(await b.notes.mine()).toBeNull();
  });

  it('needs you signed in', async () => {
    const b = await signedIn();
    await b.auth.signOut();
    await expect(b.notes.friends()).rejects.toThrow('Please sign in again');
  });
});
