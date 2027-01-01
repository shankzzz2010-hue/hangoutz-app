/**
 * The AI planner run on this device: used by demo mode, and by the live app until the
 * plan-generate function is deployed. Free sources only (the mall directory and our own places,
 * with straight-line travel estimates); Google Maps search needs the server, and the plan says so.
 * Real venues come from public/open-places.json (Overture Maps, about 13,000 of the surest listings) and
 * public/open-places-rest.json (all the others).
 * Only when that file cannot load does demo mode fall back to FIXTURE restaurants, labelled as test data.
 */
import { aiPlanner, kindLabel } from '@kaki/shared';
import { fixtureGeocoder, fixtureGoogle } from '@kaki/shared/src/aiplanner/fixtures.ts';

import { knownOpenHours, openHoursReady } from '@/lib/backend/openPlaces';
import {
  UserFacingError,
  type AiDraft,
  type AiOptionsInput,
  type AiPlanResponse,
  type HiddenThing,
  type Place,
} from '@/lib/backend/types';

type Candidate = aiPlanner.Candidate;
type CandidateQuery = aiPlanner.CandidateQuery;
type GeoHit = aiPlanner.GeoHit;

const BAND = ['free', 'under_10', 'under_25', 'over_25', 'over_25', 'over_25'] as const;

/** Our catalogue places as planner candidates (same rules as the server's catalogue source). */
export function catalogueFrom(places: readonly Place[], fetchedAt: string) {
  const rows: aiPlanner.CatalogueRow[] = places
    .filter((p) => !p.name.startsWith('SAMPLE'))
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      cost_band: BAND[p.priceBand] ?? null,
      photo_path: null,
      photo_representative: p.photoRepresentative,
      indoor: p.indoor,
      description: p.description,
      kind: p.kind,
    }));
  const photo = new Map(
    places.map((p) => [p.id, p.photoRepresentative ? null : (p.photoUrl ?? null)]),
  );
  const byId = new Map(places.map((p) => [p.id, p]));
  const all = rows
    .map((r) => aiPlanner.candidateFromCatalogue(r, fetchedAt, () => ''))
    .filter((c): c is Candidate => c !== null)
    .map((c) => ({ ...c, photoUrl: photo.get(c.providerId) ?? null }));
  return async (q: CandidateQuery) => {
    const want = aiPlanner.catalogueFilterFor(q.kind, q.title, q.text, q.activity);
    if (!want) return [];
    return all.filter((c) => {
      const p = byId.get(c.providerId);
      const value = want.column === 'kind' ? p?.kind : p?.category;
      const name = c.name.toLowerCase();
      if (want.column === 'activity')
        return (
          (want.values.includes(c.name) || (!!p?.kind && !!want.kinds?.includes(p.kind))) &&
          aiPlanner.distanceKm(q, c) * 1000 <= q.radiusM
        );
      return (
        (want.column === 'name'
          ? want.values.every((w) => name.includes(w))
          : !!value && want.values.includes(value)) &&
        (!want.name || want.name.test(c.name)) &&
        aiPlanner.distanceKm(q, c) * 1000 <= q.radiusM
      );
    });
  };
}

let openRows: Promise<aiPlanner.OpenPlaceRow[] | null> | null = null;
/** The website's own copy of every open place, fetched once, the first time it is needed. */
export function loadOpenPlaces(): Promise<aiPlanner.OpenPlaceRow[] | null> {
  const base = typeof document === 'undefined' ? (process.env.EXPO_PUBLIC_WEB_URL ?? '') : '';
  const file = (name: string) =>
    fetch(`${base}/${name}.json`)
      .then(async (r) =>
        r.ok ? aiPlanner.rowsFromFile((await r.json()) as aiPlanner.OpenPlacesFile) : null,
      )
      .catch(() => null);
  openRows ??= Promise.all([file('open-places'), file('open-places-rest'), openHoursReady()])
    .then(([first, rest]) => {
      const ids = new Set(first?.map((r) => r.id));
      return first && [...first, ...(rest ?? []).filter((r) => !ids.has(r.id))];
    })
    .then((rows) => {
      if (!rows) openRows = null;
      return rows;
    });
  return openRows;
}

const plainName = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function deviceDeps(opts: {
  places: readonly Place[];
  search: (q: string) => Promise<{ name: string; address: string; lat: number; lng: number }[]>;
  demo: boolean;
  open?: aiPlanner.OpenPlaceRow[] | null;
  /** What this person said is not for them. */
  hidden?: readonly HiddenThing[];
  now?: Date;
}): aiPlanner.PlannerDeps {
  const now = opts.now ?? new Date();
  const recorded = fixtureGeocoder();
  const geocode = async (q: string): Promise<GeoHit[]> => {
    const fromRecord = await recorded(q);
    if (fromRecord.length) return fromRecord;
    // A postal code: any place we know at that code. No map service is asked from this device.
    if (/^\d{6}$/.test(q)) {
      const at = [...opts.places, ...(opts.open ?? [])].find(
        (p) => p.lat != null && p.lng != null && p.address?.includes(q),
      );
      return at ? [{ name: 'Start', address: q, lat: at.lat!, lng: at.lng!, postalCode: q }] : [];
    }
    const wanted = plainName(q);
    const own = opts.places.filter(
      (p) => p.lat != null && p.lng != null && plainName(p.name) === wanted,
    );
    if (wanted && own.length)
      return own.map((p) => ({
        name: p.name,
        address: p.address ?? p.name,
        lat: p.lat!,
        lng: p.lng!,
        postalCode: null,
      }));
    const hits = await opts.search(q).catch(() => []);
    return hits.map((h) => ({ ...h, postalCode: null }));
  };
  return {
    now,
    geocode,
    google: opts.demo && !opts.open ? fixtureGoogle(now).client : null,
    knownHours: () => openHoursReady().then(knownOpenHours),
    open: opts.open ? aiPlanner.openPlacesFrom(opts.open, now.toISOString()) : null,
    catalogue: catalogueFrom(opts.places, now.toISOString()),
    osm: null,
    router: null,
    showtimes: null,
    llm: null,
    forecast: (date) => aiPlanner.officialForecast(date, now),
    ...hiddenDeps(opts.places, opts.hidden ?? []),
  };
}

/** "Not for me", the same rules as the server's `hiddenFor` and `ownTaste`. */
function hiddenDeps(places: readonly Place[], hidden: readonly HiddenThing[]) {
  if (!hidden.length) return {};
  const of = (type: HiddenThing['type']) =>
    new Set(hidden.filter((h) => h.type === type).map((h) => h.id));
  const [ids, kinds] = [of('place'), of('kind')];
  const mine = places.filter((p) => ids.has(p.id));
  const pin = (p: Place) => ({ id: `catalogue:${p.id}`, name: p.name, lat: p.lat, lng: p.lng });
  const list: aiPlanner.HiddenPlace[] = [
    ...mine.map(pin),
    ...[...of('event')].map((id) => ({ id: `event:${id}`, name: '', lat: null, lng: null })),
    ...places
      .filter((p) => p.kind && kinds.has(p.kind))
      .map((p) => ({ ...pin(p), kind: kindLabel(p.kind) ?? p.kind! })),
  ];
  return {
    hidden: () => Promise.resolve(list),
    taste: aiPlanner.tasteFrom([
      ...mine.map((p) => ({ action: 'hidden', tags: aiPlanner.kindTags(p) })),
      ...[...kinds].map((k) => ({ action: 'hidden', tags: [k] })),
    ]),
  };
}

export const DEMO_NOTE =
  'Demo: restaurants named "FIXTURE" are made-up test data, not real venues. The live app searches Google Maps.';

/** Demo only: the synthetic FIXTURE places must never read as Google data or as verified. */
function asTestData(c: Candidate): Candidate {
  if (!c.name.startsWith('FIXTURE')) return c;
  const prov = {
    ...c.prov,
    source: 'fixture' as const,
    sourceUrl: null,
    status: 'unverified' as const,
  };
  return {
    ...c,
    provider: 'fixture',
    prov,
    attribution: null,
    cuisineProv: c.cuisineProv && {
      ...c.cuisineProv,
      source: 'fixture' as const,
      status: 'unverified' as const,
    },
    containmentProv: c.containmentProv && {
      ...c.containmentProv,
      source: 'fixture' as const,
      status: 'unverified' as const,
    },
    cost: c.cost && {
      ...c.cost,
      prov: { ...c.cost.prov, source: 'fixture' as const, status: 'unverified' as const },
    },
  };
}

function labelTestData(plan: aiPlanner.Plan): aiPlanner.Plan {
  return {
    ...plan,
    stops: plan.stops.map((s) => ({
      ...s,
      candidate: asTestData(s.candidate),
      alternatives: s.alternatives.map(asTestData),
    })),
    unfilled: plan.unfilled.map((u) => ({ ...u, relaxOptions: u.relaxOptions.map(asTestData) })),
  };
}

/** The planner's own sentences reach the screen as they are; anything else is a fault. */
async function said<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof aiPlanner.EditError || e instanceof aiPlanner.UnreadableRequest)
      throw new UserFacingError(e.message);
    throw e;
  }
}

export function optionsOnDevice(
  deps: aiPlanner.PlannerDeps,
  input: AiOptionsInput,
): Promise<aiPlanner.OptionsResult> {
  return said(() => aiPlanner.findOptions(input.text, deps, input));
}

export async function generateOnDevice(
  deps: aiPlanner.PlannerDeps,
  input: {
    text: string;
    date?: string;
    start?: string;
    steps?: aiPlanner.Step[];
    frame?: aiPlanner.DayFrame;
    others?: string[];
    around?: Candidate[];
    shared?: aiPlanner.SharedDay;
  },
  demo: boolean,
): Promise<AiPlanResponse> {
  const r = await said(() => aiPlanner.generate(input.text, deps, input));
  if (r.kind === 'question')
    return { kind: 'question', requirements: r.requirements, question: r.question };
  const plan =
    demo && !deps.open ? labelTestData({ ...r.plan, notes: [DEMO_NOTE, ...r.plan.notes] }) : r.plan;
  return { kind: 'plan', requirements: r.requirements, plan, verdict: r.verdict, source: 'device' };
}

/** `deps` is only called for "add a stop", the one edit that searches. */
export async function editOnDevice(
  draft: AiDraft,
  edit: aiPlanner.EditOp,
  deps: () => Promise<aiPlanner.PlannerDeps>,
): Promise<AiDraft> {
  return said(async () => {
    const out =
      edit.op === 'add'
        ? await aiPlanner.addStop(draft.plan, draft.requirements, edit.text, await deps())
        : edit.op === 'more'
          ? await aiPlanner.editPlan(draft.plan, draft.requirements, edit, await deps())
          : await aiPlanner.applyEdit(draft.plan, draft.requirements, edit, {
              router: null,
              now: new Date(),
            });
    const demo = draft.plan.notes[0] === DEMO_NOTE;
    return { ...out, plan: demo ? labelTestData(out.plan) : out.plan, source: draft.source };
  });
}
