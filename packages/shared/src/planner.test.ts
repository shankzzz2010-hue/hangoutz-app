import { describe, expect, it } from 'vitest';

import {
  activityScore,
  buildPlan,
  findNamedPlace,
  editedPlan,
  itemFor,
  candidateCost,
  costText,
  plannerCacheKey,
  plannerRequestHash,
  plannerInputSchema,
  rankCandidates,
  rejectReason,
  swapPlanStop,
  travelEstimate,
  validateGeneratedPlan,
  type PlanCandidate,
  type PlannerInput,
} from './planner.ts';

const base: PlanCandidate = {
  kind: 'place',
  id: 'x',
  name: 'X',
  area: 'Bugis',
  lat: 1.3,
  lng: 103.855,
  topic: 'food',
  tags: [],
  weather: 'indoor',
  costBand: 'under_10',
  priceMin: null,
  priceMax: null,
  nearestMrt: 'Bugis',
  walkMinutes: 4,
  startsAt: null,
  endsAt: null,
  heartedByMe: false,
  friendHearts: 0,
  hasPhoto: true,
};
const c = (over: Partial<PlanCandidate>): PlanCandidate => ({ ...base, ...over });

const input: PlannerInput = {
  origin: { name: 'Bugis', lat: 1.3, lng: 103.855 },
  travelLimit: 30,
  topics: ['food', 'arts_culture'],
  freeText: '',
  date: '2027-01-09',
  startTime: '14:00',
  duration: '2_4h',
  budget: 'under_25',
  budgetScope: 'person',
  groupSize: 3,
  constraints: [],
};

const POOL = [
  c({ id: 'hawker', name: 'Hawker', topic: 'food', weather: 'sheltered', costBand: 'under_10' }),
  c({
    id: 'museum',
    name: 'Museum',
    topic: 'arts_culture',
    costBand: 'free',
    lat: 1.297,
    lng: 103.851,
  }),
  c({
    id: 'park',
    name: 'Park',
    topic: 'outdoors',
    weather: 'outdoor',
    costBand: 'free',
    lat: 1.29,
    lng: 103.86,
  }),
  c({ id: 'pricey', name: 'Pricey', topic: 'food', costBand: 'over_25' }),
  c({ id: 'far', name: 'Far', topic: 'food', costBand: 'free', lat: 1.44, lng: 103.7 }),
  c({
    id: 'gig',
    kind: 'event',
    name: 'Gig',
    topic: 'music_performance',
    costBand: 'free',
    startsAt: '2027-01-08T12:00:00Z',
    endsAt: '2027-01-10T12:00:00Z',
  }),
  c({
    id: 'old-gig',
    kind: 'event',
    name: 'Old gig',
    costBand: 'free',
    startsAt: '2026-12-01T12:00:00Z',
  }),
];

describe('planner input', () => {
  it('accepts a full answer set and refuses unknown keys or bad dates', () => {
    expect(plannerInputSchema.safeParse(input).success).toBe(true);
    expect(plannerInputSchema.safeParse({ ...input, extra: 1 }).success).toBe(false);
    expect(plannerInputSchema.safeParse({ ...input, date: '9 Jan' }).success).toBe(false);
    expect(
      plannerInputSchema.safeParse({ ...input, origin: { name: 'Paris', lat: 48.8, lng: 2.3 } })
        .success,
    ).toBe(false);
  });
});

describe('hard constraints', () => {
  it('drops over-budget, too-far and wrong-day items, and keeps the rest', () => {
    expect(rejectReason(POOL[3]!, input)).toBe('budget');
    expect(rejectReason(POOL[4]!, input)).toBe('travel');
    expect(rejectReason(POOL[6]!, input)).toBe('date');
    expect(rejectReason(POOL[5]!, input)).toBeNull();
  });

  it('weather constraints exclude unknown weather', () => {
    const aircon = { ...input, constraints: ['aircon' as const] };
    expect(rejectReason(c({ weather: null }), aircon)).toBe('weather');
    expect(rejectReason(c({ weather: 'sheltered' }), aircon)).toBe('weather');
    expect(
      rejectReason(c({ weather: 'sheltered' }), { ...input, constraints: ['covered'] }),
    ).toBeNull();
  });

  it('a group budget is shared out per person', () => {
    // $25 for a group of 3 is $8.33 each: an "up to $10" place no longer fits.
    const three = {
      ...input,
      budget: 'under_25' as const,
      budgetScope: 'group' as const,
      groupSize: 3,
    };
    expect(rejectReason(c({ costBand: 'under_10' }), three)).toBe('budget');
    expect(rejectReason(c({ costBand: 'free' }), three)).toBeNull();
    // $50 for two is $25 each.
    const two = {
      ...input,
      budget: 'under_50' as const,
      budgetScope: 'group' as const,
      groupSize: 2,
    };
    expect(rejectReason(c({ costBand: 'under_25' }), two)).toBeNull();
    expect(rejectReason(c({ costBand: 'over_25' }), two)).toBe('budget');
  });
});

describe('ranking', () => {
  it('is deterministic and prefers matching, hearted things', () => {
    const a = rankCandidates(POOL, input).map((r) => r.id);
    const b = rankCandidates([...POOL].reverse(), input).map((r) => r.id);
    expect(a).toEqual(b);
    const hearted = rankCandidates(
      [...POOL, c({ id: 'loved', name: 'Loved', heartedByMe: true, friendHearts: 2 })],
      input,
    );
    expect(hearted[0]!.id).toBe('loved');
  });
});

describe('buildPlan', () => {
  it('builds stops in time order, within budget, with real ids and estimated travel', () => {
    const r = buildPlan(POOL, input);
    if (!r.ok) throw new Error('expected a plan');
    const ids = new Set(POOL.map((p) => p.id));
    expect(r.plan.items.length).toBe(3);
    for (const it of r.plan.items) expect(ids.has(it.venueId)).toBe(true);
    expect(r.plan.items.map((i) => i.start)).toEqual([...r.plan.items.map((i) => i.start)].sort());
    expect(r.plan.items[0]!.start).toBe('14:00');
    expect(r.plan.totalCostPerPerson.max).toBeLessThanOrEqual(25);
    expect(r.plan.travel.estimated).toBe(true);
    expect(r.plan.items.at(-1)!.travelToNextMinutes).toBeNull();
    expect(r.plan.warnings.some((w) => w.includes('estimates'))).toBe(true);
    expect(new Set(r.plan.items.map((i) => i.venueId)).size).toBe(r.plan.items.length);
  });

  it('says why nothing fits instead of inventing a stop', () => {
    const pool = POOL.filter((p) => p.weather !== 'indoor' || p.costBand !== 'free');
    const r = buildPlan(pool, { ...input, budget: 'free', constraints: ['aircon'] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.rejected).length).toBeGreaterThan(0);
  });

  it('flags accessibility as unverified rather than promising it', () => {
    const r = buildPlan(POOL, { ...input, constraints: ['accessible'] });
    if (!r.ok) throw new Error('expected a plan');
    expect(r.plan.warnings.join(' ')).toMatch(/not recorded/);
  });
});

describe('validateGeneratedPlan', () => {
  const good = buildPlan(POOL, input);
  if (!good.ok) throw new Error('expected a plan');

  it('accepts a valid plan and recomputes facts the model may not change', () => {
    const tampered = {
      ...good.plan,
      generatedBy: 'model',
      items: good.plan.items.map((i) => ({
        ...i,
        costPerPerson: { min: 0, max: 0, verified: true },
        name: 'Renamed',
      })),
    };
    const v = validateGeneratedPlan(tampered, input, POOL);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.plan.items[0]!.name).not.toBe('Renamed');
      expect(v.plan.items.map((i) => i.costPerPerson)).toEqual(
        good.plan.items.map((i) => i.costPerPerson),
      );
    }
  });

  it('rejects a fabricated venue id', () => {
    const fake = { ...good.plan, items: [{ ...good.plan.items[0], venueId: 'made-up-cafe' }] };
    const v = validateGeneratedPlan(fake, input, POOL);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.join()).toMatch(/unknown venue made-up-cafe/);
  });

  it('rejects a real venue that breaks a hard constraint, repeats, extra keys and the wrong date', () => {
    const pricey = { ...good.plan, items: [{ ...good.plan.items[0], venueId: 'pricey' }] };
    expect(validateGeneratedPlan(pricey, input, POOL).ok).toBe(false);
    const twice = { ...good.plan, items: [good.plan.items[0], good.plan.items[0]] };
    expect(validateGeneratedPlan(twice, input, POOL).ok).toBe(false);
    expect(validateGeneratedPlan({ ...good.plan, rating: 5 }, input, POOL).ok).toBe(false);
    expect(validateGeneratedPlan({ ...good.plan, date: '2027-02-01' }, input, POOL).ok).toBe(false);
    expect(validateGeneratedPlan('not json', input, POOL).ok).toBe(false);
  });
});

describe('helpers', () => {
  it('costs come from stored prices or bands, labelled when estimated', () => {
    expect(candidateCost(c({ priceMin: 12, priceMax: 12 }))).toEqual({
      min: 12,
      max: 12,
      verified: true,
    });
    expect(costText(candidateCost(c({ costBand: 'under_10' })))).toBe('Up to $10 (estimate)');
    expect(costText(candidateCost(c({ costBand: 'free' })))).toBe('Free');
    expect(candidateCost(c({ costBand: null })).verified).toBe(false);
  });

  it('travel estimates are rounded and never zero', () => {
    expect(travelEstimate(0.1)).toBe(5);
    expect(travelEstimate(5)).toBe(25);
  });

  it('cache key ignores the order of chips', () => {
    expect(plannerCacheKey({ ...input, topics: ['arts_culture', 'food'] })).toBe(
      plannerCacheKey(input),
    );
  });

  it('request hash is 64 hex characters, stable, and differs by answers', async () => {
    const h = await plannerRequestHash(input);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await plannerRequestHash({ ...input, topics: [...input.topics].reverse() })).toBe(h);
    expect(await plannerRequestHash({ ...input, groupSize: input.groupSize + 1 })).not.toBe(h);
  });
});

describe('editedPlan', () => {
  it('re-times stops after a reorder and drops unknown venues', () => {
    const r = buildPlan(POOL, input);
    if (!r.ok) throw new Error('expected a plan');
    const reversed = [...r.plan.items].reverse();
    const fake = { ...reversed[0]!, venueId: 'made-up' };
    const e = editedPlan(r.plan, [...reversed, fake], input, POOL);
    expect(e.items.map((i) => i.venueId)).toEqual(reversed.map((i) => i.venueId));
    expect(e.items[0]!.start).toBe(reversed[0]!.start);
    expect(e.items.at(-1)!.travelToNextMinutes).toBeNull();
    const starts = e.items.map((i) => i.start);
    expect(starts).toEqual([...starts].sort());
  });

  it('a swapped-in stop gets its stored cost, not a made-up one', () => {
    const r = buildPlan(POOL, input);
    if (!r.ok) throw new Error('expected a plan');
    const park = POOL.find((p) => p.id === 'park')!;
    const e = editedPlan(r.plan, [itemFor(park, input, 60)], input, POOL);
    expect(e.items[0]!.costPerPerson).toEqual({ min: 0, max: 0, verified: true });
  });

  it('the summary follows the stops after an edit', () => {
    const r = buildPlan(POOL, input);
    if (!r.ok) throw new Error('expected a plan');
    const park = POOL.find((p) => p.id === 'park')!;
    const e = editedPlan(r.plan, [itemFor(park, input, 60)], input, POOL);
    expect(e.summary).toContain(park.name);
    for (const gone of r.plan.items.filter((i) => i.venueId !== park.id)) {
      expect(e.summary).not.toContain(gone.name);
    }
  });
});

describe('swapPlanStop', () => {
  const POOL2 = [
    ...POOL,
    c({ id: 'cafe', name: 'Cafe', topic: 'food', costBand: 'under_10', lat: 1.301, lng: 103.856 }),
    c({ id: 'gallery', name: 'Gallery', topic: 'arts_culture', costBand: 'free', lat: 1.299 }),
  ];

  it('changes only the chosen stop and keeps its slot', () => {
    const r = buildPlan(POOL2, input);
    if (!r.ok) throw new Error('expected a plan');
    const s = swapPlanStop(r.plan, 1, input, POOL2);
    if (!s.ok) throw new Error('expected a swap');
    expect(s.removedId).toBe(r.plan.items[1]!.venueId);
    expect(s.plan.items[1]!.venueId).toBe(s.addedId);
    expect(s.plan.items[0]!.venueId).toBe(r.plan.items[0]!.venueId);
    expect(s.plan.items[2]!.venueId).toBe(r.plan.items[2]!.venueId);
    expect(s.plan.items[0]!.start).toBe(r.plan.items[0]!.start);
    expect(s.plan.items[1]!.durationMinutes).toBe(r.plan.items[1]!.durationMinutes);
    expect(new Set(s.plan.items.map((i) => i.venueId)).size).toBe(3);
  });

  it('recalculates totals and never breaks the budget or the hard rules', () => {
    const r = buildPlan(POOL2, input);
    if (!r.ok) throw new Error('expected a plan');
    let plan = r.plan;
    for (let k = 0; k < 6; k++) {
      const s = swapPlanStop(plan, 0, input, POOL2);
      if (!s.ok) break;
      plan = s.plan;
      const added = POOL2.find((p) => p.id === s.addedId)!;
      expect(rejectReason(added, input)).toBeNull();
      expect(plan.totalCostPerPerson.max ?? Infinity).toBeLessThanOrEqual(25);
      const sum = plan.items.reduce((t, i) => t + (i.costPerPerson.max ?? 0), 0);
      expect(plan.totalCostPerPerson.max).toBe(sum);
      expect(plan.totalCostGroup.max).toBe(sum * input.groupSize);
      expect(plan.travel.totalMinutes).toBe(
        plan.items.reduce((t, i) => t + (i.travelToNextMinutes ?? 0), 0),
      );
      for (const id of ['pricey', 'far', 'old-gig']) expect(s.addedId).not.toBe(id);
    }
  });

  it('cycles back to the stop it replaced, so undoing by swapping is possible', () => {
    const r = buildPlan(POOL2, input);
    if (!r.ok) throw new Error('expected a plan');
    const s = swapPlanStop(r.plan, 0, input, POOL2);
    if (!s.ok) throw new Error('expected a swap');
    expect(s.plan.items[0]!.alternatives).toContain(s.removedId);
  });

  it('says so when nothing else fits, and leaves the plan alone', () => {
    const only = [POOL[0]!];
    const r = buildPlan(only, input);
    if (!r.ok) throw new Error('expected a plan');
    expect(swapPlanStop(r.plan, 0, input, only)).toEqual({ ok: false, reason: 'no_alternative' });
    expect(swapPlanStop(r.plan, 5, input, only)).toEqual({ ok: false, reason: 'no_stop' });
  });
});

describe('what do you want to do', () => {
  const POOL2 = [
    ...POOL,
    c({
      id: 'bowl',
      name: 'Superbowl',
      topic: 'sports_fitness',
      placeKind: 'arcade',
      costBand: 'under_25',
      lat: 1.301,
      lng: 103.856,
    }),
    c({
      id: 'pool',
      name: 'Delta Swimming Complex',
      topic: 'sports_fitness',
      placeKind: 'pool',
      costBand: 'under_10',
      area: 'Bukit Merah',
      lat: 1.292,
      lng: 103.83,
    }),
    c({
      id: 'farpool',
      name: 'Far Swimming Complex',
      topic: 'sports_fitness',
      placeKind: 'pool',
      costBand: 'under_10',
      area: 'Woodlands',
      lat: 1.44,
      lng: 103.79,
    }),
  ];
  const ask = (activities: PlannerInput['activities'], over: Partial<PlannerInput> = {}) =>
    buildPlan(POOL2, { ...input, topics: [], activities, ...over });

  it('accepts rows of activity and optional place, and a 1 hour plan', () => {
    expect(
      plannerInputSchema.safeParse({
        ...input,
        duration: '1h',
        activities: [{ what: 'swim' }, { what: 'eat', where: 'Bugis' }],
      }).success,
    ).toBe(true);
    expect(plannerInputSchema.safeParse({ ...input, activities: [{ what: '' }] }).success).toBe(
      false,
    );
    const r = buildPlan(POOL, { ...input, duration: '1h' });
    expect(r.ok && r.plan.items.length).toBe(1);
  });

  it('matches everyday words to kinds of places', () => {
    const pool = POOL2.find((x) => x.id === 'pool')!;
    expect(activityScore(pool, 'swimming')).toBeGreaterThan(0);
    expect(activityScore(pool, 'bowling')).toBe(0);
    expect(
      activityScore(
        POOL2.find((x) => x.id === 'bowl')!,
        'bowling',
      ),
    ).toBeGreaterThan(0);
  });

  it('uses each row in order and labels the stop with what was asked', () => {
    const tight = ask([{ what: 'swim' }, { what: 'bowling' }]);
    // Both together break the $25 cap: bowling is left out and the plan says why.
    expect(tight.ok && tight.plan.warnings.join(' ')).toMatch(/anywhere for “bowling”/);
    const r = ask([{ what: 'swim' }, { what: 'bowling' }], { budget: 'flexible' });
    if (!r.ok) throw new Error('no plan');
    expect(r.plan.items[0]?.venueId).toBe('pool');
    expect(r.plan.items[0]?.activity).toBe('swim');
    expect(r.plan.items[1]?.venueId).toBe('bowl');
    expect(r.plan.title.toLowerCase()).toContain('swim');
  });

  it('a swapped stop keeps its label only when the new place still fits it', () => {
    const r = ask([{ what: 'swim' }], { budget: 'flexible', travelLimit: null });
    if (!r.ok) throw new Error('no plan');
    const i = r.plan.items.findIndex((x) => x.activity === 'swim');
    const s = swapPlanStop(
      r.plan,
      i,
      {
        ...input,
        topics: [],
        activities: [{ what: 'swim' }],
        budget: 'flexible',
        travelLimit: null,
      },
      POOL2,
    );
    if (!s.ok) throw new Error('no swap');
    const after = s.plan.items.find((x) => x.venueId === s.addedId)!;
    const pool = POOL2.find((x) => x.id === s.addedId)!;
    if (activityScore(pool, 'swim') > 0) expect(after.activity).toBe('swim');
    else expect(after.activity).toBeUndefined();
  });

  it('picks the matching place nearest the stop before it', () => {
    const north = c({
      id: 'northfood',
      name: 'Northpoint Food Court',
      topic: 'food',
      placeKind: 'hawker',
      costBand: 'under_10',
      area: 'Woodlands',
      lat: 1.437,
      lng: 103.786,
    });
    const r = buildPlan([...POOL2, north], {
      ...input,
      topics: [],
      budget: 'flexible',
      travelLimit: null,
      activities: [{ what: 'eat', where: 'Northpoint Food Court' }, { what: 'swim' }],
    });
    if (!r.ok) throw new Error('no plan');
    expect(r.plan.items[0]?.venueId).toBe('northfood');
    expect(r.plan.items[1]?.venueId).toBe('farpool');
  });

  it('pins a named place, and finds places by area', () => {
    expect(findNamedPlace('superbowl', POOL2)).toMatchObject({
      kind: 'place',
      candidate: { id: 'bowl' },
    });
    expect(findNamedPlace('Woodlands', POOL2)).toEqual({ kind: 'area', area: 'Woodlands' });
    const r = ask([{ what: 'swim', where: 'Woodlands' }], { travelLimit: null });
    expect(r.ok && r.plan.items[0]?.venueId).toBe('farpool');
  });

  it('keeps a named place that breaks a rule but says so', () => {
    const r = ask([{ what: 'eat', where: 'Pricey' }]);
    if (!r.ok) throw new Error('no plan');
    expect(r.plan.items[0]?.venueId).toBe('pricey');
    expect(r.plan.warnings.join(' ')).toMatch(/Heads up: Pricey is outside your budget/);
  });

  it('never invents a place it cannot find, and the note survives edits', () => {
    const r = ask([{ what: 'karaoke', where: 'Nowhere Lounge' }]);
    if (!r.ok) throw new Error('no plan');
    expect(r.plan.items.every((i) => POOL2.some((p) => p.id === i.venueId))).toBe(true);
    expect(r.plan.warnings.join(' ')).toMatch(/Couldn’t find a place called “Nowhere Lounge”/);
    expect(r.plan.warnings.join(' ')).toMatch(/Couldn’t find anywhere for “karaoke”/);
    const edited = editedPlan(r.plan, r.plan.items.slice(0, 1), { ...input, topics: [] }, POOL2);
    expect(edited.warnings.join(' ')).toMatch(/Nowhere Lounge/);
  });
});
