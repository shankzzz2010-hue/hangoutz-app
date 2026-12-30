// place-photo (ADR-092): one Google photo for an open place that has none of its own, fetched when
// somebody opens its page. Nothing of Google's is kept except the place id, which its terms allow.
// The caller can only name one of our records.
import { z } from 'zod';

import { guardLimit } from '../_shared/kaki/aiplanner/google.ts';
import { samePlace } from '../_shared/kaki/samePlace.ts';
import { clientIp, handler, parseBody, serviceClient, sha256Hex } from '../_shared/http.ts'; // prettier-ignore
import { allowDaily, plannerCache } from '../_shared/planner.ts';
import { guestOrUser } from '../_shared/planner_http.ts';

const bodySchema = z.object({ id: z.string().min(1).max(80).regex(/^[\w-]+$/) }); // prettier-ignore
const API = 'https://places.googleapis.com/v1';
const DAY = 86_400;

type Found = { places?: { id: string; displayName?: { text: string }; location?: { latitude: number; longitude: number } }[] }; // prettier-ignore
type Photos = {
  photos?: {
    name: string;
    googleMapsUri?: string;
    authorAttributions?: { displayName?: string; uri?: string; photoUri?: string }[];
  }[];
};

Deno.serve(
  handler(async (req) => {
    const { userId } = await guestOrUser(req);
    const { id } = await parseBody(req, bodySchema);
    const none = { photo: null };
    const key = Deno.env.get('GOOGLE_PLACES_KEY');
    // Off until Google allows photo requests: on a trial billing account the daily quota is 0,
    // and every try would still spend a search the planner needs.
    if (!key || Deno.env.get('GOOGLE_PHOTOS') !== 'on') return none;
    const svc = serviceClient();
    const now = new Date();

    // 30 a day for a person or a network, so nobody can use up the month for everyone.
    const who = userId ?? (await sha256Hex(`photo:${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}:${clientIp(req)}`)).slice(0, 32); // prettier-ignore
    const mine = await svc.rpc('hit_rate_limit', { p_key: `gphoto:${who}`, p_max: 30, p_window_seconds: DAY }); // prettier-ignore
    if (mine.error || mine.data !== true) return none;

    const place = (await svc.from('open_places').select('name,lat,lng').eq('id', id).maybeSingle()).data; // prettier-ignore
    if (!place) return none;

    // Both counters are shared with nothing else they could overrun: the database refuses past 80%.
    const count = async (sku: 'text_search_pro' | 'place_details_photos') => {
      const r = await svc.rpc('api_usage_hit', {
        p_provider: 'google_places',
        p_sku: sku,
        p_month: new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 7),
        p_limit: guardLimit(sku),
      });
      return !r.error && r.data === true;
    };
    const ask = async <T>(url: string, mask: string | null, body?: unknown): Promise<T | null> => {
      const res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, ...(mask ? { 'X-Goog-FieldMask': mask } : {}) }, // prettier-ignore
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => null);
      // The status only: never the address called, which names the place and the photo.
      if (!res?.ok) console.warn('place-photo: Google answered', res?.status ?? 'nothing');
      return res?.ok ? ((await res.json()) as T) : null;
    };

    const cache = plannerCache(svc);
    const slot = `gplace:${id}`;
    let known = (await cache.get(slot)) as { placeId: string | null } | null;
    if (!known) {
      // The planner needs this allowance too, so photos take at most 60 searches a day.
      if (!(await allowDaily(svc, 'photo_search', now)()) || !(await count('text_search_pro')))
        return none;
      const found = await ask<Found>(`${API}/places:searchText`, 'places.id,places.displayName,places.location', {
        textQuery: place.name,
        regionCode: 'SG',
        languageCode: 'en',
        pageSize: 3,
        locationBias: { circle: { center: { latitude: place.lat, longitude: place.lng }, radius: 100 } },
      }); // prettier-ignore
      if (!found) return none;
      const match = found.places?.find(
        (p) => p.location && samePlace(place, { name: p.displayName?.text ?? '', lat: p.location.latitude, lng: p.location.longitude }), // prettier-ignore
      );
      known = { placeId: match?.id ?? null };
      await cache.set(slot, known, 30 * DAY);
    }
    if (!known.placeId) return none;

    // Asking only for `photos` is the free, unlimited kind of detail call.
    const details = await ask<Photos>(
      `${API}/places/${encodeURIComponent(known.placeId)}`,
      'photos',
    );
    const photo = details?.photos?.[0];
    if (!photo || !(await count('place_details_photos'))) return none;
    const media = await ask<{ photoUri?: string }>(`${API}/${photo.name}/media?maxWidthPx=1000&skipHttpRedirect=true`, null); // prettier-ignore
    if (!media?.photoUri) return none;
    const by = photo.authorAttributions?.[0];
    const https = (u?: string) => (u?.startsWith('//') ? `https:${u}` : u?.startsWith('https://') ? u : null); // prettier-ignore
    return {
      photo: {
        url: media.photoUri,
        author: by?.displayName ?? null,
        authorUrl: https(by?.uri),
        avatarUrl: https(by?.photoUri),
        mapsUrl: https(photo.googleMapsUri),
      },
    };
  }),
);
