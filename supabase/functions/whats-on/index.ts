// whats-on: the films in Singapore cinemas on one day (ADR-073), for the movie cards and Explore. Read
// from Showfind like the session times are: five cinema pages at most, kept six hours, robots.txt
// obeyed, 200 pages a day for the whole app. Nothing about the person is used or kept.
import { z } from 'zod';

import { filmsNow } from '../_shared/kaki/aiplanner/showfind.ts';
import { addDays, sgDateOf } from '../_shared/kaki/aiplanner/time.ts';
import { handler, HttpError, parseBody, requireUser, serviceClient } from '../_shared/http.ts';
import { allowDaily, plannerCache } from '../_shared/planner.ts';
import { plannerRateLimit } from '../_shared/planner_http.ts';

const bodySchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

Deno.serve(
  handler(async (req) => {
    await plannerRateLimit(await requireUser(req));
    const { date } = await parseBody(req, bodySchema);
    const now = new Date();
    const today = sgDateOf(now);
    // Cinemas list about a week ahead.
    if (date < today || date > addDays(today, 7))
      throw new HttpError(400, 'Cinemas list about a week ahead.');
    if (Deno.env.get('PLANNER_SHOWFIND') !== 'on') return { films: null };
    const svc = serviceClient();
    const films = await filmsNow(
      { fetchFn: fetch, cache: plannerCache(svc), now, allow: allowDaily(svc, 'showfind', now) },
      date,
    ).catch(() => null);
    return { films };
  }),
);
