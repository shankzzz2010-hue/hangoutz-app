import type { PlanListItem } from '@/lib/backend';

import { answerSummary, nextAction, planDashboard, planPhase } from './lifecycle';

const NOW = Date.parse('2026-12-17T07:00:00Z');
const H = 3_600_000;
const iso = (offsetHours: number) => new Date(NOW + offsetHours * H).toISOString();

const plan = (over: Partial<PlanListItem> = {}): PlanListItem => ({
  id: 'p',
  title: 'Supper',
  coverPlaceId: null,
  host: null,
  shareCode: 'abcdefgh',
  startsAt: null,
  voteDeadline: null,
  status: 'voting',
  isCreator: true,
  createdAt: iso(-24),
  stopCount: 1,
  firstStopName: null,
  yesCount: 1,
  myResponse: 'yes',
  yesTimes: [],
  kind: 'scheduled',
  archivedAt: null,
  interestedCount: 0,
  maybeCount: 0,
  noCount: 0,
  peopleCount: 3,
  ...over,
});

describe('planPhase', () => {
  it('is open until someone else answers, then tentative', () => {
    expect(planPhase(plan(), NOW)).toBe('open');
    expect(planPhase(plan({ interestedCount: 1 }), NOW)).toBe('tentative');
  });
  it('a passed deadline asks for a decision instead of closing the plan', () => {
    expect(planPhase(plan({ voteDeadline: iso(-1) }), NOW)).toBe('needs_decision');
  });
  it('a confirmed plan becomes completed only after it happens', () => {
    expect(planPhase(plan({ status: 'locked', startsAt: iso(5) }), NOW)).toBe('confirmed');
    expect(planPhase(plan({ status: 'locked', startsAt: iso(-10) }), NOW)).toBe('completed');
  });
  it('a plan whose time passed without confirming never reads as completed', () => {
    expect(planPhase(plan({ startsAt: iso(-10), yesCount: 3 }), NOW)).toBe('lapsed');
  });
  it('an undated plan nobody answered for two weeks goes quiet', () => {
    expect(planPhase(plan({ createdAt: iso(-15 * 24) }), NOW)).toBe('lapsed');
    expect(planPhase(plan({ createdAt: iso(-15 * 24), maybeCount: 1 }), NOW)).toBe('tentative');
  });
  it('cancelled and archived win', () => {
    expect(planPhase(plan({ status: 'cancelled' }), NOW)).toBe('cancelled');
    expect(planPhase(plan({ archivedAt: iso(-1) }), NOW)).toBe('archived');
  });
});

describe('planDashboard', () => {
  const list = [
    plan({ id: 'invite', isCreator: false, myResponse: null, startsAt: iso(30) }),
    plan({ id: 'decide', voteDeadline: iso(-2) }),
    plan({ id: 'soon', status: 'locked', startsAt: iso(3) }),
    plan({ id: 'later', startsAt: iso(48), interestedCount: 1 }),
    plan({ id: 'undated' }),
    plan({ id: 'done', status: 'locked', startsAt: iso(-48) }),
    plan({ id: 'quiet', startsAt: iso(-48) }),
    plan({ id: 'off', status: 'cancelled' }),
  ];
  it('sorts plans into what needs you, what is coming and what is over', () => {
    const d = planDashboard(list, NOW);
    expect(d.invitations.map((p) => p.id)).toEqual(['invite']);
    expect(d.decide.map((p) => p.id)).toEqual(['decide']);
    expect(d.upcoming.map((p) => p.id)).toEqual(['soon', 'later', 'undated']);
    expect(d.past.map((p) => p.id)).toEqual(['done']);
    expect(d.archived.map((p) => p.id).sort()).toEqual(['off', 'quiet']);
  });
  it('filters and searches', () => {
    expect(planDashboard(list, NOW, { filter: 'joined' }).invitations).toHaveLength(1);
    expect(planDashboard(list, NOW, { filter: 'mine' }).invitations).toHaveLength(0);
    const d = planDashboard([plan({ id: 'a', title: 'Bowling' }), plan({ id: 'b' })], NOW, {
      query: 'bowl',
    });
    expect(d.upcoming.map((p) => p.id)).toEqual(['a']);
  });
});

it('summarises answers and the next step', () => {
  expect(answerSummary(plan({ yesCount: 2, maybeCount: 1, noCount: 1 }))).toBe(
    '2 going · 1 maybe · 1 can’t',
  );
  expect(nextAction(plan({ voteDeadline: iso(-1) }), 'needs_decision')).toBe(
    'Confirm, extend or archive',
  );
  expect(nextAction(plan({ isCreator: false, myResponse: null }), 'open')).toBe('Answer');
});
