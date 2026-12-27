import { create } from 'zustand';

/** A place to look at on Google Maps without leaving Hangoutz (ADR-079). */
export type MapPlace = {
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  googleId?: string | null;
};

export const useMapSheet = create<{ place: MapPlace | null }>(() => ({ place: null }));
/** Opens the sheet with Google's own map in it. Shown by <MapSheet />, mounted once at the root. */
export const openMap = (place: MapPlace) => useMapSheet.setState({ place });
export const closeMap = () => useMapSheet.setState({ place: null });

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
