// plan-options (v4 release 2): "I want a beach but don't know which". Three to five real places side
// by side, with what is different about each. One stop's search, never a whole plan. The start is used
// for the journeys, then dropped: it is not logged, stored or sent to a model.
import { z } from 'zod';

import { EditError } from '../_shared/kaki/aiplanner/edit.ts';
import { findOptions, MATTERS } from '../_shared/kaki/aiplanner/options.ts';
import { UnreadableRequest } from '../_shared/kaki/aiplanner/read.ts';
import { handler, HttpError, parseBody, sha256Hex } from '../_shared/http.ts';
import { ownTaste, plannerDeps, recordCosts } from '../_shared/planner.ts';
import { guestOrUser, recordRun } from '../_shared/planner_http.ts';

const bodySchema = z.object({
  text: z.string().trim().min(3).max(200),
  start: z.string().trim().max(80).nullish(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  near: z.boolean().optional(),
  matters: z.enum(MATTERS).optional(),
  groupId: z.string().uuid().nullish(),
});
const A_DAY = 25;

Deno.serve(
  handler(async (req) => {
    const { userId, db, may } = await guestOrUser(req);
    const body = await parseBody(req, bodySchema);
    if (!(await may('plans')))
      throw new HttpError(
        429,
        'That is all the planning a guest gets in a day. Make a free account to carry on.',
      );
    // One hash for every lookup, so the daily count finds them and nothing about the words is kept.
    const hash = await sha256Hex('ai_v1:options');
    const done = userId
      ? await db
          .from('plan_generations')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('kind', 'partial')
          .eq('request_hash', hash)
          .gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
      : { count: 0 };
    if ((done.count ?? 0) >= A_DAY)
      throw new HttpError(429, 'That is a lot of choices for one day. Try again tomorrow.');
    const startedAt = Date.now();
    const deps = {
      ...plannerDeps(db, {
        userId,
        groupId: userId ? (body.groupId ?? null) : null,
        google: await may('google'),
      }),
      ...(userId ? { taste: await ownTaste(db) } : { friends: async () => [] }),
    };
    const out = await findOptions(body.text, deps, {
      ...(body.date ? { date: body.date } : {}),
      start: body.start ?? null,
      near: body.near ?? false,
      matters: body.matters ?? 'any',
    }).catch((e: unknown) => {
      if (e instanceof EditError) throw new HttpError(400, e.message);
      if (e instanceof UnreadableRequest) throw new HttpError(422, e.message);
      throw e;
    });
    if (userId)
      await recordRun(db, {
        kind: 'partial',
        hash,
        usedModel: false,
        model: null,
        usage: { tokensIn: 0, tokensOut: 0 },
        googleCalls: deps.budget.used,
        costUsd: 0,
        verdict: null,
      });
    await recordCosts({ ...deps.calls, google: deps.budget.used }, 0, startedAt);
    return out;
  }),
);
