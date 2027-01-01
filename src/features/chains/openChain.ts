import { chainKey, chainName } from '@kaki/shared';
import { router } from 'expo-router';
import { create } from 'zustand';

import type { Place } from '@/lib/backend';

import type { At } from './chainIndex';

type Asked = {
  key: string;
  name: string;
  /** Where "closest" is measured from, and what to call it. In memory only. */
  at: At;
  of: string | null;
  /** The tab they came from stays lit. */
  tab?: 'ideas' | 'plans';
  /** On the way to a plan: which are picked, and picking one more. False when the day is full. */
  pick?: { on: readonly string[]; toggle: (p: Place, on: boolean) => boolean };
};
export const useChainPage = create<{ asked: Asked | null }>(() => ({ asked: null }));

/** All branches of one business, on a page of their own: going back returns to where they were. */
export function openChain(name: string, more: Omit<Asked, 'key' | 'name'>) {
  const key = chainKey(name);
  useChainPage.setState({ asked: { key, name: chainName(name), ...more } });
  router.push({ pathname: '/chain/[key]', params: { key } });
}
