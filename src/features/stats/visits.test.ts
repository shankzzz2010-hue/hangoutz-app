import { backend } from '@/lib/backend';
import { kv } from '@/lib/storage';

import { countVisit, isReal } from './visits';

jest.mock('@/lib/backend', () => ({ backend: { metrics: { countVisit: jest.fn() } } }));
const sent = backend.metrics.countVisit as jest.Mock;

describe('counting visits', () => {
  it('counts a browser once a day, and as new only once', async () => {
    const saved = new Map<string, string>();
    jest.spyOn(kv, 'get').mockImplementation(async (k) => saved.get(k) ?? null);
    jest.spyOn(kv, 'set').mockImplementation(async (k, v) => void saved.set(k, v));
    if (typeof window !== 'undefined' && window.location) delete (window as { location?: unknown }).location; // prettier-ignore
    await Promise.all([countVisit('open'), countVisit('open')]);
    await countVisit('open');
    expect(sent.mock.calls).toEqual([['open', true]]);
    saved.set('hangoutz.visit.v1.open', '2026-01-01');
    await countVisit('open');
    expect(sent).toHaveBeenLastCalledWith('open', false);
  });
  it('leaves out the dashboard, trial copies and robots', () => {
    expect(isReal('hangoutz.pages.dev', '/home', false)).toBe(true);
    expect(isReal('hangoutz.pages.dev', '/stats', false)).toBe(false);
    expect(isReal('463e95aa.hangoutz.pages.dev', '/', false)).toBe(false);
    expect(isReal('hangoutz.pages.dev', '/', true)).toBe(false);
  });
});
