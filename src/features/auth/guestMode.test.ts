import { useDraft } from '@/features/planpage/draftStore';
import { GUEST_KEY, useKeptStore } from '@/features/planpage/kept';
import { kv } from '@/lib/storage';

import { useGuest } from './guestMode';

jest.mock('@/lib/backend', () => ({ backend: {}, isDemo: true }));

const tab = new Map<string, string>();
beforeAll(() => {
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => tab.get(k) ?? null,
      setItem: (k: string, v: string) => void tab.set(k, v),
      removeItem: (k: string) => void tab.delete(k),
    },
  });
});

describe('looking round as a guest', () => {
  it('lasts through a refresh and ends when they leave', () => {
    useGuest.getState().enter();
    useGuest.getState().setTastes({ interests: ['food.ramen'], customInterests: [] });
    useGuest.setState({ on: false, interests: [] });
    useGuest.getState().start();
    expect(useGuest.getState()).toMatchObject({ on: true, interests: ['food.ramen'] });
    useGuest.getState().leave();
    expect(useGuest.getState()).toMatchObject({ on: false, interests: [] });
    expect(tab.size).toBe(0);
  });
  it('keeps plans in the tab only, and brings them along to an account', async () => {
    const set = jest.spyOn(kv, 'set').mockResolvedValue();
    jest.spyOn(kv, 'get').mockResolvedValue(null);
    const day = '2999-01-01';
    const plan = { id: 'k1', title: 'A day', date: day, steps: [{ what: 'Bowling', where: '' }], stops: [], startTime: null, endTime: null, budget: null, begins: null, at: Date.now() }; // prettier-ignore
    await useKeptStore.getState().load(GUEST_KEY);
    useKeptStore.setState({ list: [plan as never] });
    useKeptStore.getState().drop('nothing');
    expect(tab.get(GUEST_KEY)).toContain('Bowling');
    expect(set).not.toHaveBeenCalled();
    await useKeptStore.getState().load('hangoutz.unfinished.v1.someone');
    expect(useKeptStore.getState().list).toHaveLength(1);
    expect(tab.get(GUEST_KEY)).toBe('[]');
    expect(set).toHaveBeenCalledWith('hangoutz.unfinished.v1.someone', expect.stringContaining('Bowling')); // prettier-ignore
    expect(useDraft.getState()).toBeTruthy();
  });
});
