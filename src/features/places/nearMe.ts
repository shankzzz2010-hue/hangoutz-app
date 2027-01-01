import { haversineMetres } from '@kaki/shared';
import * as Location from 'expo-location';
import { create } from 'zustand';

import type { Place } from '@/lib/backend';

export type LatLng = { lat: number; lng: number };

/** Less sure than this is not "here". */
const ROUGH_M = 2000;

type NearMe = {
  /** Kept in memory on this device only: never saved, never sent to our servers. */
  me: LatLng | null;
  /** A town picked to look around, instead of their own. In memory, like the spot. */
  town: string | null;
  look: (town: string) => void;
  locating: boolean;
  /** Foreground, one-off, only when the user taps "Near me" (spec 9). */
  locate: () => Promise<'ok' | 'denied' | 'error'>;
  forget: () => void;
};

export const useNearMe = create<NearMe>((set) => ({
  me: null,
  town: null,
  look: (town) => set({ town, me: null }),
  locating: false,
  locate: async () => {
    set({ locating: true });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return 'denied';
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      // A laptop may only know the city. Measuring from there would put everything kilometres off.
      if ((pos.coords.accuracy ?? 0) > ROUGH_M) return 'error';
      set({ me: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
      return 'ok';
    } catch {
      return 'error';
    } finally {
      set({ locating: false });
    }
  },
  forget: () => set({ me: null }),
}));

/** Distance in metres from `me`, computed on the device. */
export function distanceTo(me: LatLng, p: Pick<Place, 'lat' | 'lng'>): number {
  return haversineMetres(me, { lat: p.lat, lng: p.lng });
}

/** "350 m" / "2.4 km" */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

export function sortByDistance<T extends LatLng>(places: readonly T[], me: LatLng): T[] {
  return [...places].sort((a, b) => distanceTo(me, a) - distanceTo(me, b));
}
