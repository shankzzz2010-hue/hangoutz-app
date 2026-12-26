import { MRT_STATIONS, nearestStation } from '@kaki/shared';

import { useToast } from '@/components';
import { useNearMe } from '@/features/places/nearMe';

import { useDraft } from './draftStore';

/** "Near me": the nearest station's name goes into "You're coming from", where you can see it. */
export function useStartNearMe() {
  const toast = useToast();
  const ask = useDraft((s) => s.ask);
  const locate = useNearMe((s) => s.locate);
  return async () => {
    const now = useDraft.getState();
    if (now.fromTouched && now.from.trim()) return;
    const r = await locate();
    const me = useNearMe.getState().me;
    const near = r === 'ok' && me ? nearestStation(me, MRT_STATIONS) : null;
    if (near && near.metres < 15_000) ask({ from: near.station.name, fromTouched: true });
    else if (!useDraft.getState().from.trim())
      toast('We could not find you. Type your town under “You’re coming from”.');
  };
}
