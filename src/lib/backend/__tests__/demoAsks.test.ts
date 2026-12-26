import { createDemoBackend, DEMO_CODE } from '../demo';
import type { NewAsk } from '../types';

async function signedIn() {
  const b = createDemoBackend(() => null);
  await b.auth.sendCode('a@b.co');
  await b.auth.verifyCode('a@b.co', DEMO_CODE);
  return b;
}
const ask = (over: Partial<NewAsk> = {}): NewAsk => ({
  body: 'Anyone free for Mac’s tonight?',
  audience: 'friends',
  startsAt: null,
  location: null,
  ...over,
});

// A SAMPLE friend answers a few seconds after you ask: not while these tests count answers.
beforeEach(() => jest.useFakeTimers({ advanceTimers: true }));
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('demo plan messages', () => {
  it('one tap says yes, opens the plan and its chat, and one more tap undoes it', async () => {
    const b = await signedIn();
    const first = (await b.plans.stories()).find((a) => !a.isMine)!;
    expect(first).toMatchObject({ myAnswer: null, audience: null });
    await expect(b.chats.openPlan(first.planId)).rejects.toThrow();

    await b.plans.answerAsk(first.planId, 'yes');
    const after = (await b.plans.stories()).find((a) => a.planId === first.planId)!;
    expect(after).toMatchObject({ myAnswer: 'yes', inCount: first.inCount + 1 });
    expect((await b.plans.list()).some((p) => p.id === first.planId)).toBe(true);
    const chat = await b.chats.openPlan(first.planId);
    expect((await b.chats.list()).find((c) => c.id === chat)).toMatchObject({ kind: 'plan' });

    await b.plans.answerAsk(first.planId, null);
    const undone = (await b.plans.stories()).find((a) => a.planId === first.planId)!;
    expect(undone).toMatchObject({ myAnswer: null, inCount: first.inCount });
    expect((await b.chats.list()).some((c) => c.id === chat)).toBe(false);
  });

  it('sends with only a message, and refuses what cannot be sent', async () => {
    const b = await signedIn();
    const { id } = await b.plans.ask(ask());
    expect((await b.plans.stories()).find((a) => a.planId === id)).toMatchObject({
      isMine: true,
      audience: 'friends',
      location: null,
      startsAt: null,
    });
    await expect(b.plans.ask(ask({ body: '  ' }))).rejects.toThrow();
    await expect(
      b.plans.ask(ask({ startsAt: new Date(Date.now() - 3_600_000).toISOString() })),
    ).rejects.toThrow('passed');
    await expect(b.plans.ask(ask({ audience: 'picked', people: ['u-mei'] }))).rejects.toThrow(
      'only ask friends',
    );
  });

  it('puts a group’s plan in that group’s chat, not on the strip', async () => {
    const b = await signedIn();
    const { id } = await b.plans.ask(ask({ audience: 'group', groupId: 'group-supper' }));
    expect((await b.plans.stories()).some((a) => a.planId === id)).toBe(false);
    const chat = await b.chats.openPlan(id);
    expect((await b.chats.plans(chat)).some((a) => a.planId === id)).toBe(true);
    expect((await b.chats.messages(chat)).at(-1)).toMatchObject({ planId: id, isMine: true });
  });

  it('puts a plan for one friend in your chat with them, whole, and only there', async () => {
    const b = await signedIn();
    const { id } = await b.plans.ask(ask({ audience: 'picked', people: ['u-ben'] }));
    expect((await b.plans.stories()).some((a) => a.planId === id)).toBe(false);
    const chat = await b.chats.openDm('u-ben');
    expect((await b.chats.plans(chat)).find((p) => p.planId === id)).toMatchObject({
      isMine: true,
      canOpen: true,
    });
  });

  it('sends a plan you already have into a chat', async () => {
    const b = await signedIn();
    const plan = (await b.plans.list())[0]!;
    const chat = await b.chats.openDm('u-aisha');
    await b.chats.sendPlan(chat, plan.id);
    const card = (await b.chats.plans(chat)).find((p) => p.planId === plan.id)!;
    expect(card.title).toBe(plan.title);
    expect(card.stops.length).toBeGreaterThan(0);
  });

  it('keeps close friends to friends, and unfriending takes them off the list', async () => {
    const b = await signedIn();
    await b.friends.setClose('u-ben', true);
    expect((await b.friends.close()).sort()).toEqual(['u-aisha', 'u-ben', 'u-weiling']);
    await expect(b.friends.setClose('u-mei', true)).rejects.toThrow();
    await b.friends.remove('u-ben');
    expect((await b.friends.close()).sort()).toEqual(['u-aisha', 'u-weiling']);
    await b.friends.setClose('u-aisha', false);
    await b.friends.setClose('u-weiling', false);
    await expect(b.plans.ask(ask({ audience: 'close' }))).rejects.toThrow('close friends first');
  });
});
