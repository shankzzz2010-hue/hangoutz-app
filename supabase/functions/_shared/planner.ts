/**
 * Server-side wiring for the AI planner functions (plan-generate, plan-edit, plan-confirm-showtime).
 * Every secret stays here: ONEMAP_EMAIL / ONEMAP_PASSWORD, GOOGLE_PLACES_KEY, PLANNER_AI_SECRET.
 * Without them the planner still runs on the free sources and says results may be less complete.
 */
import type { PeopleSay } from './kaki/context.ts';
import { kindLabel } from './kaki/explore.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { onemapToken, searchLocations } from './kaki/onemap.ts';
import {
  googleClient,
  GoogleBudget,
  guardLimit,
  type QuotaStore,
} from './kaki/aiplanner/google.ts';
import type { EventRow } from './kaki/aiplanner/events.ts';
import type { PlannerDeps } from './kaki/aiplanner/pipeline.ts';
import type { Geocoder } from './kaki/aiplanner/resolve.ts';
import type { CandidateQuery } from './kaki/aiplanner/retrieve.ts';
import {
  candidateFromCatalogue,
  catalogueFilterFor,
  kindTags,
  overpassSearch,
  type CatalogueRow,
  type JsonCache,
} from './kaki/aiplanner/sources.ts';
import {
  candidateFromOpenPlace,
  stillThere,
  openPlacesArgs,
  type OpenPlaceRow,
} from './kaki/aiplanner/open.ts';
import { googleRouter, onemapRouter, type Router } from './kaki/aiplanner/travel.ts';
import { officialForecast } from './kaki/aiplanner/forecast.ts';
import type { HiddenPlace } from './kaki/aiplanner/hidden.ts';
import { tasteFrom } from './kaki/aiplanner/rank.ts';
import { words } from './kaki/aiplanner/what.ts';
import type { Candidate, Slot } from './kaki/aiplanner/types.ts';
import { providerFromEnv } from './kaki/aiplanner/llm.ts';
import { showfindSource } from './kaki/aiplanner/showfind.ts';
import type { SocialContext } from './kaki/aiplanner/reasons.ts';
import { serviceClient } from './http.ts';
import { readHoursFile, type HoursFile, type KnownHours } from './kaki/placeHours.ts';

// OneMap tokens last about 3 days; one per warm instance, refreshed a day early.
let onemap: { token: string; until: number } | null = null;
export async function onemapAccess(): Promise<string | null> {
  if (onemap && onemap.until > Date.now()) return onemap.token;
  const email = Deno.env.get('ONEMAP_EMAIL');
  const password = Deno.env.get('ONEMAP_PASSWORD');
  if (!email || !password) return null;
  try {
    const token = await onemapToken(email, password);
    onemap = { token, until: Date.now() + 2 * 86_400_000 };
    return token;
  } catch (e) {
    console.error('onemap token', e instanceof Error ? e.message : e);
    return null;
  }
}

const geocoder: Geocoder = async (q) => {
  const t = await onemapAccess();
  if (!t) return [];
  try {
    return (await searchLocations(q, t, fetch, 3)).map((h) => ({
      name: h.name,
      address: h.address,
      lat: h.lat,
      lng: h.lng,
      postalCode: h.postalCode,
    }));
  } catch {
    onemap = null;
    return [];
  }
};

/** planner_cache as a JsonCache (service role). Never holds Google content. */
export function plannerCache(db: SupabaseClient): JsonCache {
  return {
    async get(key) {
      const r = await db
        .from('planner_cache')
        .select('value, expires_at')
        .eq('key', key)
        .maybeSingle();
      if (r.error || !r.data || new Date(r.data.expires_at).getTime() < Date.now()) return null;
      return r.data.value;
    },
    async set(key, value, ttlSeconds) {
      await db.from('planner_cache').upsert({
        key,
        value,
        expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      });
    },
  };
}

const quotaStore = (db: SupabaseClient): QuotaStore => ({
  async increment(provider, sku, month, limit) {
    const r = await db.rpc('api_usage_hit', {
      p_provider: provider,
      p_sku: sku,
      p_month: month,
      p_limit: limit,
    });
    // Fail closed: if the counter cannot be read, Google is not called.
    return !r.error && r.data === true;
  },
});

function catalogueSource(user: SupabaseClient, fetchedAt: string) {
  const base = Deno.env.get('SUPABASE_URL') ?? '';
  const photo = (p: string) => `${base}/storage/v1/object/public/place-photos/${p}`;
  return async (q: CandidateQuery) => {
    // Recognising a venue Google found: by its name, whatever its kind.
    const want = q.venue
      ? { column: 'name' as const, values: words(q.venue).slice(0, 3) }
      : catalogueFilterFor(q.kind, q.title, q.text, q.activity);
    if (!want) return [];
    const d = q.radiusM / 111_000;
    const near = () =>
      user
        .from('places')
        .select(
          'id, name, category, address, lat, lng, cost_band, photo_path, photo_representative, indoor, weather, description, kind',
        )
        .eq('status', 'active')
        .gte('lat', q.lat - d)
        .lte('lat', q.lat + d)
        .gte('lng', q.lng - d)
        .lte('lng', q.lng + d);
    let query = near();
    if (want.column === 'activity') {
      const got = await Promise.all([
        want.values.length ? near().in('name', want.values).limit(100) : null,
        want.kinds?.length ? near().in('kind', want.kinds).limit(400) : null,
      ]);
      const rows = got.flatMap((x) => (x?.data ?? []) as CatalogueRow[]);
      return [...new Map(rows.map((r) => [r.id, r])).values()]
        .map((row) => candidateFromCatalogue(row, fetchedAt, photo))
        .filter((c): c is NonNullable<typeof c> => c !== null);
    }
    if (want.column === 'name')
      // Words from the parser are letters and digits only, so no wildcard can come in.
      for (const w of want.values) query = query.ilike('name', `%${w.replace(/[^a-z0-9]/gi, '')}%`);
    else query = query.in(want.column, want.values);
    const r = await query.limit(400);
    return ((r.data ?? []) as CatalogueRow[])
      .filter((row) => !want.name || want.name.test(row.name))
      .map((row) => candidateFromCatalogue(row, fetchedAt, photo))
      .filter((c): c is NonNullable<typeof c> => c !== null);
  };
}

type Tastes = { friend_id: string; friend_name: string; place_name: string; kind: string };

/** Friends' visible hearts, shared interests and similar places. Every rule on who may be shown
 * lives in the database functions: accepted friends, visible hearts, no blocks, opted in. */
async function socialFor(
  user: SupabaseClient,
  pool: Candidate[],
  groupId: string | null,
  interests: Promise<Pick<SocialContext, 'groupInterests' | 'ownInterests' | 'ownHearts'>>,
): Promise<SocialContext> {
  // A venue Google found may also be one of ours: hearts hang off our own id.
  const idsOf = (p: string) =>
    pool
      .flatMap((c) => [c.id, c.catalogueId ?? ''])
      .filter((id) => id.startsWith(p))
      .map((id) => id.slice(p.length));
  const kinds = [...new Set(pool.map((c) => c.category))];
  const [r, t, i] = await Promise.all([
    user.rpc('planner_friend_hearts', {
      p_place_ids: idsOf('catalogue:'),
      p_google_ids: idsOf('google_places:'),
      p_group: groupId,
    }),
    user.rpc('planner_friend_tastes', { p_kinds: kinds }),
    interests,
  ]);
  type Row = {
    friend_id: string | null;
    friend_name: string | null;
    place_key: string;
    in_group: boolean;
  };
  const byId = new Map(
    pool.flatMap((c) => [
      [c.id, c] as const,
      ...(c.catalogueId ? [[c.catalogueId, c] as const] : []),
    ]),
  );
  const exact = ((r.data ?? []) as Row[]).map((h, n) => {
    const c = byId.get(h.place_key);
    return {
      friendId: h.friend_id ?? `hidden-${n}`,
      friendName: h.friend_name,
      candidateId: c?.id ?? h.place_key,
      tags: c ? [...c.cuisine, c.category] : [],
      inGroup: h.in_group,
      placeName: c?.name ?? '',
    };
  });
  const similar = ((t.data ?? []) as Tastes[]).map((h) => ({
    friendId: h.friend_id,
    friendName: h.friend_name,
    candidateId: `taste:${h.place_name}`,
    tags: [h.kind],
    inGroup: false,
    placeName: h.place_name,
  }));
  const own = (i.ownHearts ?? []).map((h) => ({
    ...h,
    candidateId: byId.get(h.candidateId)?.id ?? h.candidateId,
  }));
  // In a group plan only the people going count, and those who shared nothing count as neutral.
  const going = groupId ? i.groupInterests[0]?.groupSize : undefined;
  return {
    hearts: [...exact, ...similar],
    ...i,
    ownHearts: own,
    ...(going != null ? { going } : {}),
  };
}

type Pinned = { name: string; lat: number | null; lng: number | null };

/** What this person said is not for them, and every place of a kind they hid. */
async function hiddenFor(user: SupabaseClient): Promise<HiddenPlace[]> {
  const r = await user
    .from('not_for_me')
    .select(
      'place_id, opportunity_id, kind, places(name, lat, lng), opportunities(title, lat, lng)',
    )
    .limit(1000);
  if (r.error) {
    console.error('not_for_me', r.error.code);
    return [];
  }
  type Row = {
    place_id: string | null;
    opportunity_id: string | null;
    kind: string | null;
    places: Pinned | null;
    opportunities: { title: string; lat: number | null; lng: number | null } | null;
  };
  const rows = (r.data ?? []) as unknown as Row[];
  const kinds = rows.flatMap((x) => (x.kind ? [x.kind] : []));
  const all = kinds.length
    ? await user.from('places').select('id, name, lat, lng, kind').in('kind', kinds).limit(1000)
    : null;
  return [
    ...rows.flatMap((x): HiddenPlace[] =>
      x.place_id && x.places
        ? [{ id: `catalogue:${x.place_id}`, ...x.places }]
        : x.opportunity_id && x.opportunities
          ? [
              {
                id: `event:${x.opportunity_id}`,
                name: x.opportunities.title,
                lat: x.opportunities.lat,
                lng: x.opportunities.lng,
              },
            ]
          : [],
    ),
    ...((all?.data ?? []) as Array<Pinned & { id: string; kind: string }>).map((p) => ({
      ...p,
      id: `catalogue:${p.id}`,
      kind: kindLabel(p.kind) ?? p.kind,
    })),
  ];
}

async function interestsFor(
  user: SupabaseClient,
  userId: string | null,
  groupId: string | null,
): Promise<Pick<SocialContext, 'groupInterests' | 'ownInterests' | 'ownHearts'>> {
  const [f, own, mine] = await Promise.all([
    user.rpc('planner_friend_interests', { p_group: groupId }),
    userId
      ? user.from('profiles').select('interests').eq('id', userId).maybeSingle()
      : Promise.resolve({ data: null }),
    userId
      ? user
          .from('hearts')
          .select('place_id, places(name, kind)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(60)
      : Promise.resolve({ data: null }),
  ]);
  type Heart = { place_id: string; places: { name: string; kind: string | null } | null };
  type Row = { interest: string; friends: number; out_of: number };
  return {
    groupInterests: ((f.data ?? []) as Row[]).map((x) => ({
      interest: x.interest,
      count: x.friends,
      groupSize: x.out_of,
    })),
    ownInterests: ((own.data as { interests?: string[] } | null)?.interests ?? []) as string[],
    ownHearts: ((mine.data ?? []) as unknown as Heart[]).flatMap((h) =>
      h.places
        ? [
            {
              candidateId: `catalogue:${h.place_id}`,
              tags: h.places.kind ? [h.places.kind] : [],
              placeName: h.places.name,
            },
          ]
        : [],
    ),
  };
}

/** 80% of each free daily allowance (reset at 00:00 UTC), and our own polite limit for Showfind. */
const DAILY_LIMIT = {
  overpass: 1000,
  workers_ai: 8000,
  showfind: 200,
  web_pages: 300,
  photo_search: 60,
  google_hours: 40,
} as const;
export const allowDaily =
  (db: SupabaseClient, provider: keyof typeof DAILY_LIMIT, now: Date) =>
  async (units = 1): Promise<boolean> => {
    const r = await db.rpc('provider_usage_hit', {
      p_provider: provider,
      p_period: now.toISOString().slice(0, 10),
      p_units: Math.ceil(units),
      p_limit: DAILY_LIMIT[provider],
    });
    return !r.error && r.data === true;
  };

/** What a run asked of each service. Counts only; the table has no user or request in it. */
export async function recordCosts(
  calls: Record<string, number>,
  costUsd: number,
  startedAt: number,
): Promise<void> {
  const { error } = await serviceClient()
    .from('planner_run_costs')
    .insert({
      calls,
      estimated_cost_usd: costUsd,
      duration_ms: Date.now() - startedAt,
    });
  if (error) console.error('planner costs', error.message);
}

/**
 * Routes for a plan's legs. OneMap (free, any map) unless PLANNER_GOOGLE_ROUTES=on, which needs the
 * website's Google map key too, because Google routes may be shown only on a Google map.
 */
export function plannerRouter(
  svc: SupabaseClient,
  now: Date,
  count: (k: string) => void = () => undefined,
): Router {
  const at = now.toISOString();
  const onemapRoute = onemapRouter(onemapAccess, at);
  const key = Deno.env.get('GOOGLE_PLACES_KEY');
  const google =
    key && Deno.env.get('PLANNER_GOOGLE_ROUTES') === 'on'
      ? googleRouter(
          key,
          () => {
            count('google_routes');
            return quotaStore(svc).increment(
              'google_places',
              'compute_routes_essentials',
              at.slice(0, 7),
              guardLimit('compute_routes_essentials'),
            );
          },
          at,
        )
      : null;
  return async (...a) => {
    const g = google ? await google(...a).catch(() => null) : null;
    if (g) return g;
    count('onemap_route');
    return onemapRoute(...a);
  };
}

const HOURS_URL = 'https://hangoutz.pages.dev/open-hours.json';
let hoursFile: Promise<ReadonlyMap<string, KnownHours>> | null = null;
/** The website's own file, read once by each instance. Without it a plan simply has no hours. */
export function knownHours(): Promise<ReadonlyMap<string, KnownHours>> {
  hoursFile ??= fetch(HOURS_URL, { signal: AbortSignal.timeout(4000) })
    .then(async (r) => {
      if (!r.ok) throw new Error(`hours ${r.status}`);
      const known = readHoursFile((await r.json()) as HoursFile);
      // Our own places are in it by their short name.
      const slugs = [...known.keys()].filter((k) => !/^[0-9a-f]{8}-/.test(k));
      const ours = await serviceClient().from('places').select('id, slug').in('slug', slugs);
      for (const p of (ours.data ?? []) as { id: string; slug: string }[])
        known.set(p.id, known.get(p.slug)!);
      return known;
    })
    .catch(() => {
      hoursFile = null;
      return new Map();
    });
  return hoursFile;
}

export function plannerDeps(
  user: SupabaseClient,
  opts: {
    userId?: string | null;
    groupId?: string | null;
    now?: Date;
    /** False for a guest past the day's searches: our own and open places only. */
    google?: boolean;
  } = {},
): PlannerDeps & { budget: GoogleBudget; calls: Record<string, number> } {
  const now = opts.now ?? new Date();
  const groupId = opts.groupId ?? null;
  const svc = serviceClient();
  const fetchedAt = now.toISOString();
  const budget = new GoogleBudget();
  const key = opts.google === false ? null : (Deno.env.get('GOOGLE_PLACES_KEY') ?? null);
  const cache = plannerCache(svc);
  const calls: Record<string, number> = {};
  const count = (k: string) => {
    calls[k] = (calls[k] ?? 0) + 1;
  };
  const allowOsm = allowDaily(svc, 'overpass', now);
  let interests: ReturnType<typeof interestsFor> | null = null;
  let hidden: ReturnType<typeof hiddenFor> | null = null;
  return {
    budget,
    calls,
    now,
    geocode: (q) => {
      count('onemap_search');
      return geocoder(q);
    },
    google: googleClient({
      apiKey: key,
      quota: quotaStore(svc),
      budget,
      now,
      hours: Deno.env.get('PLANNER_GOOGLE_HOURS') !== 'off',
    }),
    catalogue: catalogueSource(user, fetchedAt),
    open: async (q) => {
      const answers = await Promise.all(
        openPlacesArgs(q).map((a) => {
          count('open_places');
          return svc.rpc('search_open_places', a);
        }),
      );
      return answers.flatMap((r) =>
        ((r.data ?? []) as OpenPlaceRow[])
          .filter(stillThere)
          .map((row) => candidateFromOpenPlace(row, fetchedAt)),
      );
    },
    knownHours,
    // OpenStreetMap through Overpass is off: its public servers do not answer Supabase's addresses
    // (tested 2026-12-23), and the open places above cover the same need. PLANNER_OSM=on tries it.
    osm:
      Deno.env.get('PLANNER_OSM') !== 'on'
        ? null
        : (q) =>
            overpassSearch(q, {
              fetchFn: fetch,
              cache,
              fetchedAt,
              allow: () => {
                count('overpass');
                return allowOsm();
              },
            }),
    // Row-level security decides what the caller may see; the dates must have been checked.
    events: async () => {
      count('events');
      const r = await user
        .from('opportunities')
        .select(
          'id, title, category, location_name, address, lat, lng, starts_on, ends_on, starts_at, ends_at, price_type, price_min, price_max, external_information_url, source_url, verified_at',
        )
        .eq('status', 'published')
        .eq('audience', 'public')
        .eq('is_sample', false)
        .not('verified_at', 'is', null)
        .not('starts_on', 'is', null)
        .gte('ends_on', fetchedAt.slice(0, 10))
        .limit(300);
      return (r.data ?? []) as EventRow[];
    },
    router: plannerRouter(svc, now, count),
    groupAreas: async () =>
      groupId
        ? (((await user.rpc('planner_group_areas', { p_group: groupId })).data ?? []) as Array<{
            area: string;
            people: number;
          }>)
        : [],
    // The cinemas' own pages are off limits: Shaw serves its times only to its own page and Golden
    // Village blocks automated readers. Showfind is used only when PLANNER_SHOWFIND is on.
    showtimes:
      Deno.env.get('PLANNER_SHOWFIND') === 'on'
        ? showfindSource({
            fetchFn: fetch,
            cache,
            now,
            allow: () => {
              count('showfind');
              return allowDaily(svc, 'showfind', now)();
            },
          })
        : null,
    llm: providerFromEnv((k) => Deno.env.get(k), allowDaily(svc, 'workers_ai', now)),
    // Taken out of the text before a model reads it.
    friends: async () => {
      const r = await user
        .from('friendships')
        .select(
          'a:profiles!friendships_requester_id_fkey(username, display_name), b:profiles!friendships_addressee_id_fkey(username, display_name)',
        )
        .eq('status', 'accepted');
      // Without the names there is no asking the model.
      if (r.error) throw new Error('friends not read');
      type Row = { username: string | null; display_name: string | null } | null;
      return ((r.data ?? []) as unknown as Array<{ a: Row; b: Row }>)
        .flatMap(({ a, b }) => [a?.username, a?.display_name, b?.username, b?.display_name])
        .filter((n): n is string => !!n);
    },
    forecast: async (date) => {
      const k = `forecast:${date}:${fetchedAt.slice(0, 13)}`;
      const hit = (await cache.get(k)) as Awaited<ReturnType<typeof officialForecast>>;
      if (hit) return hit;
      const f = await officialForecast(date, now);
      if (f) await cache.set(k, f, 3600);
      return f;
    },
    socialFor: (pool: Candidate[], _slot: Slot) =>
      socialFor(
        user,
        pool,
        groupId,
        (interests ??= interestsFor(user, opts.userId ?? null, groupId)),
      ),
    // Counts only, and only where three or more people who have been agree.
    peopleSay: async (pool: Candidate[]) => {
      const own = (c: Candidate) => (c.provider === 'catalogue' ? c.id : (c.catalogueId ?? null));
      const strip = (p: string, ids: Array<string | null>) =>
        ids.filter((x): x is string => !!x?.startsWith(p)).map((x) => x.slice(p.length));
      const r = await user.rpc('people_say', {
        p_places: strip('catalogue:', pool.map(own)),
        p_google: strip(
          'google_places:',
          pool.map((c) => c.id),
        ),
      });
      const out = new Map<string, PeopleSay[]>();
      type Row = { place_key: string; question: PeopleSay['question']; weekend: boolean; yes: number; people: number; as_of: string }; // prettier-ignore
      for (const row of (r.data ?? []) as Row[])
        for (const c of pool)
          if (row.place_key === c.id || row.place_key === own(c))
            out.set(c.id, [
              ...(out.get(c.id) ?? []),
              { question: row.question, weekend: row.weekend, yes: row.yes, people: row.people, asOf: row.as_of }, // prettier-ignore
            ]);
      return out;
    },
    // Their own list only (RLS). Nobody in a group is told that something was left out, or why.
    hidden: () => (hidden ??= hiddenFor(user)),
    // Unknown age counts as a teenager: no bars or clubs.
    adult: async () => (await user.rpc('can_see_adult_places')).data === true,
    newId: () => crypto.randomUUID(),
  };
}

/** What this person usually keeps or swaps out: their own rows only (RLS). */
export async function ownTaste(user: SupabaseClient): Promise<Map<string, number>> {
  const [r, h] = await Promise.all([
    user
      .from('planner_feedback')
      .select('action, tags')
      .order('created_at', { ascending: false })
      .limit(200),
    user.from('not_for_me').select('kind, places(category, kind)').limit(200),
  ]);
  type Hidden = { kind: string | null; places: { category: string; kind: string | null } | null };
  return tasteFrom([
    ...((r.data ?? []) as Array<{ action: string; tags: string[] }>),
    ...((h.data ?? []) as unknown as Hidden[]).map((x) => ({
      action: 'hidden',
      tags: x.places ? kindTags(x.places) : x.kind ? [x.kind] : [],
    })),
  ]);
}
