// place-hours (ADR-106): Google's opening hours for a place we have none for, asked when somebody
// opens its page and shown once. Nothing of Google's is kept except the place id, which its terms
// allow. The caller can only name one of our records.
import { z } from 'zod';

import { guardLimit } from '../_shared/kaki/aiplanner/google.ts';
import { samePlace } from '../_shared/kaki/samePlace.ts';
import { clientIp, handler, parseBody, serviceClient, sha256Hex } from '../_shared/http.ts'; // prettier-ignore
import { allowDaily, knownHours, plannerCache } from '../_shared/planner.ts';
import { guestOrUser } from '../_shared/planner_http.ts';

const bodySchema = z.object({ id: z.string().min(1).max(80).regex(/^[\w-]+$/), site: z.boolean().optional() }); // prettier-ignore
const API = 'https://places.googleapis.com/v1';
const DAY = 86_400;

type Details = {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  googleMapsUri?: string;
  websiteUri?: string;
  currentOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
  regularOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
};

Deno.serve(
  handler(async (req) => {
    const { userId } = await guestOrUser(req);
    const { id, site } = await parseBody(req, bodySchema);
    const none = { hours: null, site: null };
    const key = Deno.env.get('GOOGLE_PLACES_KEY');
    if (!key || Deno.env.get('GOOGLE_HOURS') === 'off') return none;
    // Ours come first, and cost nothing.
    if (!site && (await knownHours()).has(id)) return none;
    const svc = serviceClient();
    const now = new Date();

    // 10 a day for a person or a network, so nobody can use up the month for everyone.
    const who = userId ?? (await sha256Hex(`hours:${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}:${clientIp(req)}`)).slice(0, 32); // prettier-ignore
    const mine = await svc.rpc('hit_rate_limit', { p_key: `ghours:${who}`, p_max: 10, p_window_seconds: DAY }); // prettier-ignore
    if (mine.error || mine.data !== true) return none;

    const row = async (table: 'open_places' | 'places') =>
      /^[0-9a-f-]{36}$/.test(id) || table === 'open_places'
        ? ((await svc.from(table).select('name,lat,lng').eq('id', id).maybeSingle()).data as { name: string; lat: number | null; lng: number | null } | null) // prettier-ignore
        : null;
    const place = (await row('open_places')) ?? (await row('places'));
    if (place?.lat == null || place.lng == null) return none;
    const at = { name: place.name, lat: place.lat, lng: place.lng };

    const count = async (sku: 'text_search_ids_only' | 'place_details_enterprise') => {
      const r = await svc.rpc('api_usage_hit', {
        p_provider: 'google_places',
        p_sku: sku,
        p_month: new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 7),
        p_limit: guardLimit(sku),
      });
      return !r.error && r.data === true;
    };
    const ask = async <T>(url: string, mask: string, body?: unknown): Promise<T | null> => {
      const res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': mask }, // prettier-ignore
        body: body ? JSON.stringify(body) : undefined,
      }).catch(() => null);
      // The status only: never the address called, which names the place.
      if (!res?.ok) console.warn('place-hours: Google answered', res?.status ?? 'nothing');
      return res?.ok ? ((await res.json()) as T) : null;
    };

    const cache = plannerCache(svc);
    const slot = `gplace:${id}`;
    const known = (await cache.get(slot)) as { placeId: string | null } | null;
    let googleId = known?.placeId ?? null;
    if (known && !googleId) return none;
    if (!googleId) {
      // Asking only for the id is the free kind of search; the day's share is for everybody.
      if (!(await count('text_search_ids_only'))) return none;
      const found = await ask<{ places?: { id: string }[] }>(`${API}/places:searchText`, 'places.id', {
        textQuery: at.name,
        regionCode: 'SG',
        languageCode: 'en',
        pageSize: 1,
        locationBias: { circle: { center: { latitude: at.lat, longitude: at.lng }, radius: 100 } },
      }); // prettier-ignore
      if (!found) return none;
      googleId = found.places?.[0]?.id ?? null;
      if (!googleId) {
        await cache.set(slot, { placeId: null }, 30 * DAY);
        return none;
      }
    }
    // At most 40 a day, so the free amount lasts to the end of the month.
    if (!(await allowDaily(svc, 'google_hours', now)()) || !(await count('place_details_enterprise')))
      return none; // prettier-ignore
    const d = await ask<Details>(
      `${API}/places/${encodeURIComponent(googleId)}`,
      // The website is the same kind of question as the hours, and costs no more.
      `id,displayName,location,googleMapsUri,${site ? 'websiteUri' : 'currentOpeningHours,regularOpeningHours'}`,
    );
    if (!d) return none;
    const same = d.location && samePlace(at, { name: d.displayName?.text ?? '', lat: d.location.latitude, lng: d.location.longitude }); // prettier-ignore
    if (!known) await cache.set(slot, { placeId: same ? googleId : null }, 30 * DAY);
    if (site) return { ...none, site: same && /^https?:\/\//.test(d.websiteUri ?? '') ? d.websiteUri : null }; // prettier-ignore
    const h = d.currentOpeningHours ?? d.regularOpeningHours;
    const lines = h?.weekdayDescriptions ?? [];
    if (!same || !lines.length) return none;
    return {
      hours: {
        lines: lines.slice(0, 7),
        openNow: h?.openNow ?? null,
        mapsUrl: d.googleMapsUri?.startsWith('https://') ? d.googleMapsUri : null,
      },
    };
  }),
);
