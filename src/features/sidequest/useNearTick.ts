import { MRT_STATIONS, nearestStation } from '@kaki/shared';

import { useToast } from '@/components';
import { useNearMe } from '@/features/places/nearMe';
import { useDraft } from '@/features/planpage/draftStore';

import { useSidequest } from './store';

/**
 * The "Near me" tick. Their spot is asked for once, then stays on this device. If they have not
 * typed a start, the nearest station's name goes there, where they can see and change it. With no
 * spot, their own town does instead; with neither, the tick comes off and says why.
 */
export function useNearTick(town: string | null) {
  const toast = useToast();
  const { locate, locating } = useNearMe();
  const toggle = async (on: boolean) => {
    const { set } = useSidequest.getState();
    set({ nearMe: on });
    if (!on) return;
    const r = useNearMe.getState().me ? 'ok' : await locate();
    const me = useNearMe.getState().me;
    if (r === 'ok' && me) {
      const near = nearestStation(me, MRT_STATIONS);
      const { from, fromTouched, ask } = useDraft.getState();
      if (near && near.metres < 15_000 && !(fromTouched && from.trim()))
        ask({ from: near.station.name, fromTouched: true });
      return;
    }
    if (town) return;
    set({ nearMe: false });
    toast(
      r === 'denied'
        ? 'Allow location for Hangoutz in your browser or phone settings, then tick this again.'
        : 'We could not find where you are. Try again in a moment.',
    );
  };
  return { toggle, locating };
}
