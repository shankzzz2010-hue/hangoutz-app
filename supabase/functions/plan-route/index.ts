// plan-route: the journeys between a saved plan's stops, from the routing service (OneMap), for the
// plan's map and timeline. Points come from the caller (the plan they can already see); nothing is
// saved about the person. Answers are kept a day, so reopening a plan costs nothing.
import { z } from 'zod';

import {
  legBetween,
  onemapRouter,
  quickestWay,
  wayOptions,
} from '../_shared/kaki/aiplanner/travel.ts';
import { handler, parseBody, requireUser, serviceClient, sha256Hex } from '../_shared/http.ts';
import { onemapAccess, plannerCache } from '../_shared/planner.ts';
import { plannerRateLimit } from '../_shared/planner_http.ts';

const point = z.object({
  id: z.string().min(1).max(320),
  lat: z.number().min(1.1).max(1.5),
  lng: z.number().min(103.5).max(104.2),
  leaveAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});
const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  points: z.array(point).min(2).max(12),
  /** Somebody's way there or home: worked out and returned, never kept. */
  private: z.boolean().optional(),
  /** Every way to make the first journey, to choose from. Never kept. */
  ways: z.boolean().optional(),
  /** Everyone's quickest way to the first point, one each. Never kept. */
  fan: z.boolean().optional(),
});

Deno.serve(
  handler(async (req) => {
    await plannerRateLimit(await requireUser(req));
    const { date, points, private: own, ways, fan } = await parseBody(req, bodySchema);
    if (fan) {
      const [to, ...from] = points as [(typeof points)[0], ...typeof points];
      const now = new Date().toISOString();
      const legs = await Promise.all(
        from.map((p) => quickestWay(p, to, date, p.leaveAt, onemapAccess, now)),
      );
      return { legs: legs.map((l, i) => ({ ...l, fromId: from[i]!.id, toId: to.id })) };
    }
    if (ways) {
      const [from, to] = points as [(typeof points)[0], (typeof points)[0]];
      const now = new Date().toISOString();
      const legs = await wayOptions(from, to, date, from.leaveAt, onemapAccess, now);
      return { legs: legs.map((l) => ({ ...l, fromId: from.id, toId: to.id })) };
    }
    const cache = plannerCache(serviceClient());
    const key = own
      ? null
      : `route:${await sha256Hex(JSON.stringify([date, points.map((p) => [p.lat, p.lng, p.leaveAt])]))}`;
    const hit = (key && (await cache.get(key))) as { legs: Array<Record<string, unknown>> } | null;
    const legs =
      hit?.legs ??
      (await Promise.all(
        points.slice(1).map((to, i) => {
          const from = points[i]!;
          const now = new Date().toISOString();
          return legBetween(
            from.id,
            to.id,
            from,
            to,
            'public',
            date,
            from.leaveAt,
            onemapRouter(onemapAccess, now),
            now,
          );
        }),
      ));
    if (key && !hit) await cache.set(key, { legs }, 86_400);
    return {
      legs: legs.map((l, i) => ({ ...l, fromId: points[i]!.id, toId: points[i + 1]!.id })),
    };
  }),
);
