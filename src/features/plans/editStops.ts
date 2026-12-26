import type { EditableStop, PlanDetail } from '@/lib/backend';

const STEP_MS = 15 * 60_000;

/** The stops as the editor holds them, from the plan and its stored details. */
export function editableStops(plan: PlanDetail): EditableStop[] {
  return plan.stops.map((st) => {
    const x = plan.collab.stopExtras[st.id];
    return {
      startsAt: st.startsAt,
      location: st.location,
      note: st.note,
      durationMinutes: x?.durationMinutes ?? null,
      costPerPerson: x?.costPerPerson ?? null,
      costUnverified: x?.costUnverified ?? true,
      alternatives: x?.alternatives ?? [],
      listingId: x?.listingId ?? null,
      origin: x?.origin ?? 'user',
    };
  });
}

/** Move a stop up or down; the times stay in their slots so the day still runs in order. */
export function moveStop(stops: EditableStop[], i: number, by: -1 | 1): EditableStop[] {
  const j = i + by;
  const a = stops[i];
  const b = stops[j];
  if (!a || !b) return stops;
  const next = [...stops];
  next[i] = { ...b, startsAt: a.startsAt };
  next[j] = { ...a, startsAt: b.startsAt };
  return next;
}

export function shiftTime(iso: string | null, by: number): string | null {
  return iso ? new Date(Date.parse(iso) + by * STEP_MS).toISOString() : null;
}
