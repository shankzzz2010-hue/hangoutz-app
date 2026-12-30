import { MRT_STATIONS, nearestStation } from '@kaki/shared';

import { useToast } from '@/components';
import { useNearMe } from '@/features/places/nearMe';

import { useDraft } from './draftStore';

/**
 * Where they are now: the nearest station's name goes into "You're coming from", where they can see
 * and change it. `over` writes over what is there, for someone who tapped to say so.
 */
export function useStartNearMe() {
  const toast = useToast();
  const ask = useDraft((s) => s.ask);
  const locate = useNearMe((s) => s.locate);
  return async (over = false) => {
    const now = useDraft.getState();
    if (!over && now.fromTouched && now.from.trim()) return;
    const r = await locate();
    const me = useNearMe.getState().me;
    const near = r === 'ok' && me ? nearestStation(me, MRT_STATIONS) : null;
    if (near && near.metres < 15_000) ask({ from: near.station.name, fromTouched: true });
    else if (over || !useDraft.getState().from.trim())
      toast(
        r === 'denied'
          ? 'Location is off for Hangoutz. Type where you are instead.'
          : 'We could not find you. Type where you are instead.',
      );
  };
}
