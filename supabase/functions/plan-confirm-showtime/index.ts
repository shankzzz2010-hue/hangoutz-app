// plan-confirm-showtime (AI planner v1): the person checked the cinema's own page and typed the
// session time. The movie stop is re-scheduled from it (marked "entered by you", never "verified"),
// and the meals around it move to fit. A time before the one they asked for is refused.
import { z } from 'zod';

import { applyEdit, EditError } from '../_shared/kaki/aiplanner/edit.ts';
import { handler, HttpError, parseBody, requireUser, serviceClient } from '../_shared/http.ts';
import { plannerRouter } from '../_shared/planner.ts';
import { draftSchema, plannerRateLimit, type Draft } from '../_shared/planner_http.ts';

const bodySchema = draftSchema.extend({
  stopId: z.string().min(1).max(320),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

Deno.serve(
  handler(async (req) => {
    const userId = await requireUser(req);
    await plannerRateLimit(userId);
    const body = await parseBody(req, bodySchema);
    const draft = body as unknown as Draft;
    const now = new Date();
    try {
      return await applyEdit(
        draft.plan,
        draft.requirements,
        { op: 'set_showtime', stopId: body.stopId, time: body.time },
        { router: plannerRouter(serviceClient(), now), now },
      );
    } catch (e) {
      if (e instanceof EditError) throw new HttpError(400, e.message);
      throw e;
    }
  }),
);
