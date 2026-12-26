import { useEffect, useState } from 'react';

import { kv } from '@/lib/storage';

const keyOf = (k: string) => `hangoutz.bring.${k}`;

/** What's ticked off, on this device only. */
export function useTicks(storeKey: string): [string[], (item: string) => void] {
  const [ticks, setTicks] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    void kv.get(keyOf(storeKey)).then((v) => on && setTicks(v ? v.split(',') : []));
    return () => {
      on = false;
    };
  }, [storeKey]);
  return [
    ticks,
    (item) => {
      const next = ticks.includes(item) ? ticks.filter((x) => x !== item) : [...ticks, item];
      setTicks(next);
      void (next.length ? kv.set(keyOf(storeKey), next.join(',')) : kv.remove(keyOf(storeKey)));
    },
  ];
}

/** The draft's ticks go with it when it is saved. */
export async function moveTicks(from: string, to: string) {
  const v = await kv.get(keyOf(from));
  if (v) await kv.set(keyOf(to), v);
  await kv.remove(keyOf(from));
}
