import { create } from 'zustand';

import { kv } from '@/lib/storage';

const KEY = 'hangoutz.plans.seen';
const KEEP = 100;

/** Which plans you opened, on this device only: their ring goes grey. Nobody is told. */
export const useSeenPlans = create<{ ids: readonly string[]; see: (id: string) => void }>(
  (set, get) => ({
    ids: [],
    see: (id) => {
      if (get().ids.includes(id)) return;
      const ids = [id, ...get().ids].slice(0, KEEP);
      set({ ids });
      void kv.set(KEY, JSON.stringify(ids));
    },
  }),
);

void kv.get(KEY).then((v) => {
  try {
    const ids: unknown = v ? JSON.parse(v) : [];
    if (Array.isArray(ids)) useSeenPlans.setState({ ids: ids.map(String).slice(0, KEEP) });
  } catch {
    // An unreadable list only means the rings are bright again.
  }
});
