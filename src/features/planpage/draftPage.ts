import { aiPlanner, clock12, thingsToBring, worthKnowing } from '@kaki/shared';

import type { AiDraft, AiStopSource, NewPlan, StopDraft } from '@/lib/backend';
import { stopNote } from '@/features/plans/savedHangout';

import type { PageLeg, PageStop } from './types';

type Req = AiDraft['requirements'];
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const costOf = (c: { min: number; max: number | null } | null): string | null =>
  !c
    ? null
    : c.max === 0
      ? 'Free'
      : c.max == null
        ? `From $${c.min}`
        : c.min === c.max
          ? `$${c.min}`
          : `$${c.min} to $${c.max}`;

/** One line under a stop's name: the session for a film, else why it is here for you. */
export function stopLine(s: aiPlanner.Stop): string | null {
  const m = s.movie;
  if (m) {
    if (m.enteredTime) return `${m.title}, your ${clock12(m.enteredTime)} session`;
    if (['verified', 'listed'].includes(m.showtimes.status))
      return `${m.title}, ${clock12(s.start)} session. Check it on the cinema’s site`;
    return `${m.title}. We couldn’t find the session times, so tap to add yours`;
  }
  const friend = s.reasons.find((r) => /friend|group/.test(r.type));
  if (friend) return friend.text;
  const about = s.candidate.about?.split(/(?<=[.!?])\s/)[0];
  if (about && about.length <= 120) return about;
  if (s.suggestion) return 'Our suggestion to fill the gap';
  if (s.where && s.where !== s.candidate.address && /^(inside|in|at|on) /i.test(s.where))
    return s.where;
  return s.reasons[0]?.text ?? null;
}

/** The answer on screen, as the plan page draws it. */
export function draftPage(d: AiDraft, today: string) {
  const { plan, requirements: req } = d;
  const slotOf = (s: aiPlanner.Stop) => req.slots.find((x) => x.id === s.slotId) ?? null;
  const stops: PageStop[] = plan.stops.map((s) => ({
    id: s.id,
    name: s.candidate.name,
    type: aiPlanner.typeLabel(s.candidate, slotOf(s)),
    category: s.candidate.category,
    start: s.start,
    minutes: s.durationMinutes,
    line: stopLine(s),
    address: s.candidate.address,
    cost: costOf(s.candidate.cost),
    photoUrl: s.candidate.photoUrl,
    photoRepresentative: false,
    credit: s.candidate.attribution,
    lat: s.candidate.lat,
    lng: s.candidate.lng,
  }));
  const legs: PageLeg[] = plan.legs.map((leg) => ({
    toId: leg.toId,
    text: aiPlanner.legLine(leg),
    leg,
    ends: aiPlanner.legEnds(plan, leg),
  }));
  const context = aiPlanner.contextStops(plan, req);
  const first = plan.legs.find((l) => l.toId === plan.stops[0]?.id);
  const home = plan.legs.find((l) => l.toId === 'home');
  const last = plan.stops.at(-1);
  return {
    title: aiPlanner.dayTitle(req, plan.stops),
    stops,
    legs,
    start: plan.start
      ? {
          // A postal code is somebody's home: it is only ever called "Start".
          label: plan.start.label === 'Start' ? 'Start' : `Start: ${plan.start.label}`,
          time: first ? hhmm(minutesOf(plan.stops[0]!.start) - first.minutes) : null,
        }
      : null,
    home: home && last ? { time: hhmm(minutesOf(last.end) + home.minutes) } : null,
    worth: worthKnowing({
      date: plan.date,
      today,
      stops: context,
      forecast: plan.forecast,
      movedFor: plan.movedFor,
    }),
    bring: thingsToBring({ date: plan.date, stops: context, forecast: plan.forecast }),
  };
}

/** Our own words for a stop whose name we may not store: what the person asked for. */
export function labelFor(s: aiPlanner.Stop, req: Req): string {
  if (s.kind === 'movie') return s.movie?.title ?? 'Movie';
  const slot = req.slots.find((x) => x.id === s.slotId);
  const asked = slot?.venue ?? slot?.dish ?? slot?.title;
  if (asked) return cap(asked);
  const cuisine = s.candidate.cuisine[0];
  const what = s.kind === 'meal' ? 'meal' : 'stop';
  return cuisine ? `${cap(cuisine)} ${what}` : `Planned ${what}`;
}

/** The kind of stop in the person's words ("Beach", "Dinner"), never a type Google gave. */
function askedFor(s: aiPlanner.Stop, req: Req): string {
  const slot = req.slots.find((x) => x.id === s.slotId) ?? null;
  const own = !!slot?.mealType || !!slot?.title || s.kind === 'movie';
  return own || s.candidate.provider !== 'google_places'
    ? aiPlanner.typeLabel(s.candidate, slot)
    : s.kind;
}

/**
 * What a draft may become in the database. Google's names, addresses and prices are never stored:
 * such a stop keeps our own label and the place id. The start is not part of it at all.
 */
export function toSavedPlan(
  d: AiDraft,
  groupId: string | null,
): { plan: NewPlan; sources: AiStopSource[] } {
  const { plan, requirements: req } = d;
  const starts = aiPlanner.runningStarts(plan.stops);
  const stops: StopDraft[] = plan.stops.map((s, i) => {
    const c = s.candidate;
    // Our own copy of a Google place, when we hold one, may be stored; Google's may not.
    const ours = c.provider === 'google_places' ? c.ours : undefined;
    const google = (c.provider === 'google_places' && !ours) || c.provider === 'fixture';
    const keep = ours ?? c;
    return {
      startsAt: new Date(
        `${aiPlanner.addDays(plan.date, starts[i]! >= 1440 ? 1 : 0)}T${s.start}:00+08:00`,
      ).toISOString(),
      location: google
        ? { placeId: null, name: labelFor(s, req), address: null, lat: null, lng: null }
        : {
            placeId:
              c.provider === 'catalogue'
                ? c.providerId
                : ours?.provider === 'catalogue'
                  ? ours.providerId
                  : null,
            name: keep.name,
            address: keep.address,
            lat: keep.lat,
            lng: keep.lng,
          },
      note: `${stopNote(
        askedFor(s, req),
        s.durationMinutes,
        google || !keep.cost ? null : { min: keep.cost.min, max: keep.cost.max, verified: false },
      )}${google ? ' · Google Maps place' : ''}`,
    };
  });
  const sources: AiStopSource[] = plan.stops.map((s) => ({
    provider:
      s.candidate.provider === 'fixture'
        ? 'user'
        : s.candidate.provider === 'event'
          ? 'catalogue'
          : (s.candidate.provider as AiStopSource['provider']),
    providerPlaceId: ['fixture', 'event'].includes(s.candidate.provider)
      ? null
      : s.candidate.providerId,
    stopKind: s.kind,
    provenance: {
      venue: s.candidate.prov,
      time: s.durationProv,
      ...(s.candidate.cost && s.candidate.provider !== 'google_places'
        ? {
            cost: s.candidate.cost.prov,
            range: { min: s.candidate.cost.min, max: s.candidate.cost.max },
          }
        : {}),
    },
    minutes: s.durationMinutes,
    listingId: s.candidate.provider === 'event' ? s.candidate.providerId : null,
  }));
  return {
    plan: {
      title: aiPlanner.dayTitle(req, plan.stops),
      kind: 'scheduled',
      voteDeadline: null,
      budgetMax: null,
      groupId,
      inviteeIds: [],
      stops,
    },
    sources,
  };
}
