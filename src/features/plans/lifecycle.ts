import type { PlanDetail, PlanListItem } from '@/lib/backend';

/**
 * Where a plan is in its life (ADR-051). Derived from what is stored, so nothing has to run on a
 * timer, and worded for what actually happened: a plan nobody answered "didn't go ahead", it is
 * never "completed", and a passed deadline asks the organiser to decide instead of looking failed.
 */
export type PlanPhase =
  | 'open' // nobody else has answered yet
  | 'tentative' // some interest, not confirmed
  | 'needs_decision' // the deadline passed without a confirmation
  | 'confirmed'
  | 'completed' // confirmed and its time has passed
  | 'lapsed' // its time passed (or it went quiet) without being confirmed
  | 'cancelled'
  | 'archived';

export const PHASE_LABEL: Record<PlanPhase, string> = {
  open: 'Open',
  tentative: 'Tentative',
  needs_decision: 'Needs a decision',
  confirmed: 'Confirmed',
  completed: 'Completed',
  lapsed: 'Didn’t go ahead',
  cancelled: 'Cancelled',
  archived: 'Archived',
};

const HOUR = 3_600_000;
/** A plan counts as over a few hours after it starts. */
const OVER_AFTER = 6 * HOUR;
/** An undated plan nobody answered for two weeks has gone quiet. */
const QUIET_AFTER = 14 * 24 * HOUR;

/** Answers from people other than the organiser (the organiser is always Going). */
export function otherAnswers(p: PlanListItem): number {
  return Math.max(0, p.yesCount - 1) + p.interestedCount + p.maybeCount + p.noCount;
}

export function planPhase(p: PlanListItem, now: number): PlanPhase {
  if (p.status === 'cancelled') return 'cancelled';
  if (p.archivedAt) return 'archived';
  const start = p.startsAt ? Date.parse(p.startsAt) : null;
  if (start !== null && start + OVER_AFTER < now) {
    return p.status === 'locked' ? 'completed' : 'lapsed';
  }
  if (p.status === 'locked') return 'confirmed';
  if (p.voteDeadline && Date.parse(p.voteDeadline) < now) return 'needs_decision';
  const answered = otherAnswers(p);
  if (start === null && answered === 0 && Date.parse(p.createdAt) + QUIET_AFTER < now) {
    return 'lapsed';
  }
  return answered > 0 ? 'tentative' : 'open';
}

const LIVE: ReadonlySet<PlanPhase> = new Set(['open', 'tentative', 'needs_decision', 'confirmed']);
export const isLive = (phase: PlanPhase) => LIVE.has(phase);

export type PlanDashboard = {
  /** Plans you were invited to and haven't answered. */
  invitations: PlanListItem[];
  /** Yours, waiting on you: the deadline passed, or a vote is in and needs your pick. */
  decide: PlanListItem[];
  /** Confirmed and tentative plans still to happen, soonest first, undated last. */
  upcoming: PlanListItem[];
  /** Completed plans, most recent first. */
  past: PlanListItem[];
  /** Cancelled, archived, and plans that didn't go ahead. Kept, never deleted. */
  archived: PlanListItem[];
};

export type PlanFilter = 'all' | 'mine' | 'joined';

export function planDashboard(
  list: readonly PlanListItem[],
  now: number,
  opts: { filter?: PlanFilter; query?: string } = {},
): PlanDashboard {
  const q = (opts.query ?? '').trim().toLowerCase();
  const out: PlanDashboard = { invitations: [], decide: [], upcoming: [], past: [], archived: [] };
  for (const p of list) {
    if (opts.filter === 'mine' && !p.isCreator) continue;
    if (opts.filter === 'joined' && p.isCreator) continue;
    if (q && !`${p.title} ${p.firstStopName ?? ''}`.toLowerCase().includes(q)) continue;
    const phase = planPhase(p, now);
    if (phase === 'completed') out.past.push(p);
    else if (!isLive(phase)) out.archived.push(p);
    else if (!p.isCreator && p.myResponse === null) out.invitations.push(p);
    else if (p.isCreator && phase === 'needs_decision') out.decide.push(p);
    else out.upcoming.push(p);
  }
  const at = (p: PlanListItem) => (p.startsAt ? Date.parse(p.startsAt) : null);
  const soonest = (a: PlanListItem, b: PlanListItem) =>
    (at(a) ?? Infinity) - (at(b) ?? Infinity) || b.createdAt.localeCompare(a.createdAt);
  const latest = (a: PlanListItem, b: PlanListItem) =>
    (at(b) ?? Date.parse(b.createdAt)) - (at(a) ?? Date.parse(a.createdAt));
  out.invitations.sort(soonest);
  out.decide.sort(soonest);
  out.upcoming.sort(soonest);
  out.past.sort(latest);
  out.archived.sort(latest);
  return out;
}

/** One line on who answered what, e.g. "3 going · 1 interested · 1 maybe". */
export function answerSummary(p: PlanListItem): string {
  return [
    `${p.yesCount} going`,
    p.interestedCount ? `${p.interestedCount} interested` : null,
    p.maybeCount ? `${p.maybeCount} maybe` : null,
    p.noCount ? `${p.noCount} can’t` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What the person should do next on this plan, if anything. */
export function nextAction(p: PlanListItem, phase: PlanPhase): string | null {
  if (!p.isCreator && p.myResponse === null && isLive(phase)) return 'Answer';
  if (p.isCreator && phase === 'needs_decision') return 'Confirm, extend or archive';
  if (p.isCreator && phase === 'open') return 'Invite friends';
  if (p.isCreator && phase === 'tentative') return 'Confirm when ready';
  if (phase === 'completed') return 'Do it again';
  return null;
}

/** The same phase for an open plan page (it carries every answer, not counts). */
export function detailPhase(
  plan: Pick<
    PlanDetail,
    'status' | 'archivedAt' | 'startsAt' | 'voteDeadline' | 'createdAt' | 'responses'
  >,
  now: number,
): PlanPhase {
  const count = (v: string) => plan.responses.filter((r) => r.value === v).length;
  return planPhase(
    {
      status: plan.status,
      archivedAt: plan.archivedAt,
      startsAt: plan.startsAt,
      voteDeadline: plan.voteDeadline,
      createdAt: plan.createdAt,
      yesCount: count('yes'),
      interestedCount: count('interested'),
      maybeCount: count('maybe'),
      noCount: count('no'),
    } as PlanListItem,
    now,
  );
}

export const PHASE_EXPLAINER: Record<PlanPhase, string> = {
  open: 'Waiting for friends to answer.',
  tentative: 'Some interest so far. Confirm when the details are settled.',
  needs_decision: 'The answer deadline passed. Confirm it, give people more time, or archive it.',
  confirmed: 'It’s on.',
  completed: 'This happened. Plan it again any time.',
  lapsed: 'This didn’t go ahead. You can plan it again or archive it.',
  cancelled: 'This plan was cancelled.',
  archived: 'Archived. It stays here in case you want to plan it again.',
};
