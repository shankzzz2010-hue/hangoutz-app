// plan-edit (AI planner v1): one change to a draft or saved AI plan, re-scheduled and re-validated.
//
// Swaps, removals, moves, earlier/later, "we're 30 min late", cheaper, less travel and relaxing an
// unfilled stop are deterministic: they use only candidates the plan already found, never a model,
// and never substitute silently (relaxing needs the option the person tapped). They cost nothing
// against the 3 smart edits a plan gets a day. "Another version" is one of these: a different day from
// the places already found, with the stops the person locked left alone. The result goes back to the caller; saving is a
// separate step through the plan RPCs, which check who may edit the plan.
//
// "choose" is every stop as the person swiped it, from the places already found (ADR-073). "More" asks
// for more cards round the last place chosen: a search, counted with "Add a stop".
//
// "Add a stop" is the other edit that searches: it reads one stop from the person's words and looks
// for that stop only (the same sources and Google quota guard as plan-generate, never a model),
// so existing stops keep their venues, ids and votes. Capped at 30 adds a day per person.
import { z } from 'zod';

import { applyEdit, EditError } from '../_shared/kaki/aiplanner/edit.ts';
import { addStop, moreChoices } from '../_shared/kaki/aiplanner/pipeline.ts';
import { handler, HttpError, parseBody, serviceClient, sha256Hex } from '../_shared/http.ts';
import { ownTaste, plannerDeps, plannerRouter, recordCosts } from '../_shared/planner.ts';
import { draftSchema, guestOrUser, recordRun, type Draft } from '../_shared/planner_http.ts';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const id = z.string().min(1).max(320);
const editSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('swap'), stopId: id, candidateId: id.optional() }),
  z.object({ op: z.literal('remove'), stopId: id }),
  z.object({ op: z.literal('move'), stopId: id, by: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ op: z.literal('shift'), stopId: id, minutes: z.number().int().min(-240).max(240) }),
  z.object({ op: z.literal('late'), minutes: z.number().int().min(5).max(240) }),
  z.object({ op: z.literal('cheaper') }),
  z.object({ op: z.literal('less_travel') }),
  z.object({ op: z.literal('set_showtime'), stopId: id, time: hhmm }),
  z.object({ op: z.literal('relax'), slotId: id, candidateId: id }),
  z.object({
    op: z.literal('another'),
    lock: z.array(id).max(12),
    seen: z.array(id).max(200),
  }),
  z.object({
    op: z.literal('choose'),
    picks: z
      .array(
        z.object({
          stopId: id,
          candidateId: id,
          film: z.string().trim().min(1).max(120).optional(),
        }),
      )
      .min(1)
      .max(12),
  }),
  z.object({
    op: z.literal('more'),
    stopId: id,
    near: z.object({
      lat: z.number().min(1.1).max(1.5),
      lng: z.number().min(103.5).max(104.2),
    }),
  }),
  z.object({ op: z.literal('add'), text: z.string().trim().min(3).max(200) }),
]);

const bodySchema = draftSchema.extend({ edit: editSchema });

Deno.serve(
  handler(async (req) => {
    const { userId, db, may } = await guestOrUser(req);
    const body = await parseBody(req, bodySchema);
    const draft = body as unknown as Draft;
    const now = new Date();
    try {
      if (body.edit.op === 'add' || body.edit.op === 'more') {
        if (!(await may('plans')))
          throw new HttpError(
            429,
            'That is all the planning a guest gets in a day. Make a free account to carry on.',
          );
        const since = new Date(now.getTime() - 86_400_000).toISOString();
        // One hash for every add, so the daily count finds them (the log takes only SHA-256 hashes).
        const addHash = await sha256Hex('ai_v1:add');
        const adds = userId
          ? await db
              .from('plan_generations')
              .select('id', { count: 'exact', head: true })
              .eq('user_id', userId)
              .eq('kind', 'partial')
              .eq('request_hash', addHash)
              .gte('created_at', since)
          : { count: 0 };
        if ((adds.count ?? 0) >= 30)
          throw new HttpError(429, 'That is a lot of searching for one day. Try again tomorrow.');
        const deps = {
          ...plannerDeps(db, { userId, now, google: await may('google') }),
          ...(userId ? { taste: await ownTaste(db) } : { friends: async () => [] }),
        };
        const out =
          body.edit.op === 'add'
            ? await addStop(draft.plan, draft.requirements, body.edit.text, deps)
            : await moreChoices(
                draft.plan,
                draft.requirements,
                body.edit.stopId,
                body.edit.near,
                deps,
              );
        await recordCosts({ ...deps.calls, google: deps.budget.used }, 0, now.getTime());
        if (userId)
          await recordRun(db, {
            kind: 'partial',
            hash: addHash,
            usedModel: false,
            model: null,
            usage: { tokensIn: 0, tokensOut: 0 },
            googleCalls: deps.budget.used,
            costUsd: 0,
            verdict: out.verdict.status,
            planId: body.planId ?? null,
          });
        return out;
      }
      const out = await applyEdit(draft.plan, draft.requirements, body.edit, {
        router: plannerRouter(serviceClient(), now),
        now,
        showtimes: ['another', 'swap', 'choose'].includes(body.edit.op)
          ? plannerDeps(db, { userId, now }).showtimes
          : null,
      });
      // Logged as a free (non-model) edit so a plan's edit history is visible in planner_runs.
      if (userId)
        await recordRun(db, {
          kind: 'partial',
          hash: await sha256Hex(`ai_v1:edit:${body.planId ?? draft.requirements.date}`),
          usedModel: false,
          model: null,
          usage: { tokensIn: 0, tokensOut: 0 },
          googleCalls: 0,
          costUsd: 0,
          verdict: out.verdict.status,
          planId: body.planId ?? null,
        });
      return out;
    } catch (e) {
      if (e instanceof EditError) throw new HttpError(400, e.message);
      throw e;
    }
  }),
);
