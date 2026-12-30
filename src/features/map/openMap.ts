import { create } from 'zustand';

/** A place to look at on Google Maps without leaving Hangoutz (ADR-079). */
export type MapPlace = {
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  googleId?: string | null;
};

type Pt = { lat: number; lng: number };
export type TravelBy = 'public' | 'walk' | 'drive';
/** A journey, or a whole day, shown as directions. */
export type MapTrip = { title: string; points: readonly Pt[]; by: TravelBy };

export const useMapSheet = create<{ place: MapPlace | null; trip: MapTrip | null }>(() => ({
  place: null,
  trip: null,
}));
/** Opens the sheet with Google's own map in it. Shown by <MapSheet />, mounted once at the root. */
export const openMap = (place: MapPlace) => useMapSheet.setState({ place, trip: null });
/** Directions in the same sheet. Google takes no stops on the way by public transport. */
export const openTrip = (trip: MapTrip) => useMapSheet.setState({ trip, place: null });
export const closeMap = () => useMapSheet.setState({ place: null, trip: null });

/** No address, only the country, or our own words for one we do not hold (`whereabouts()`). */
const VAGUE = /^\s*(singapore)?[\s,]*$|^(near .+ MRT|closest station: )/i;

/** What Google is asked for: the name and where it is, kept to Singapore. */
export const mapQuery = (p: MapPlace) => {
  const name = p.name.replace(/^SAMPLE · /, '');
  // With no real address a name alone can land anywhere, so the pin itself is asked for.
  if (VAGUE.test(p.address ?? '') && p.lat != null && p.lng != null)
    return `${p.lat},${p.lng} (${name})`;
  const q = [name, p.address].filter(Boolean).join(', ').trim();
  return /singapore/i.test(q) ? q : `${q}, Singapore`;
};
/** Google's embedded map: free, no key, and nothing from it passes through us. */
export const embedUrl = (p: MapPlace) =>
  `https://www.google.com/maps?q=${encodeURIComponent(mapQuery(p))}&z=16&output=embed`;

const FLAG: Record<TravelBy, string> = { public: 'r', walk: 'w', drive: 'd' };
/** Google's embedded directions: free, no key. `to` is one place, or every stop in order. */
export const directionsUrl = (from: string, to: readonly string[], by: TravelBy) =>
  `https://www.google.com/maps?saddr=${encodeURIComponent(from)}&daddr=${to
    .map(encodeURIComponent)
    .join('+to:')}&dirflg=${FLAG[by]}&output=embed`;
export const tripUrl = (t: Pick<MapTrip, 'points' | 'by'>) => {
  const [first, ...rest] = t.points.map((p) => `${p.lat},${p.lng}`);
  // One point has nowhere to go: show it.
  if (!rest.length)
    return `https://www.google.com/maps?q=${encodeURIComponent(first ?? 'Singapore')}&z=16&output=embed`;
  return directionsUrl(first!, rest, t.by);
};
