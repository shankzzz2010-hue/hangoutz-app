// plan-generate (AI planner v1): a free-text request in, a validated day plan or one question out.
//
//   1. accounts: 20 calls a minute, 200 plans a day (record_ai_plan_run). Guests: their own, lower
//      limits, and only some of their plans may search Google (guestOrUser, ADR-089)
//   2. parse: the fixed rules; words they cannot read go to the model when PLANNER_LLM_PROVIDER is
//      set (free allowance only, names and contact details removed, never logged). A model's
//      requirements are cached for 24 hours by a hash of the normalised text, unless the words
//      hold anything private
//      Where they set off from is its own field (or is taken out of the words first): it is looked
//      up for this plan, then dropped. It never reaches the model, the cache, a hash or a log
//   3. retrieve, rank, schedule and validate in packages/shared/src/aiplanner (no model involved)
//   4. the plan is returned to the caller only; nothing is saved until they tap Save
//
// Google Places content is fetched live for this answer and never written to the database.
import { z } from 'zod';

import {
  MAX_AROUND,
  MAX_SHARED,
  NOTHING_ASKED,
  type SharedDay,
} from '../_shared/kaki/aiplanner/around.ts';
import { buildPlan, parseRequest } from '../_shared/kaki/aiplanner/pipeline.ts';
import { questionFor } from '../_shared/kaki/aiplanner/parse.ts';
import { UnreadableRequest } from '../_shared/kaki/aiplanner/read.ts';
import { requirementsFromSteps, withFrame } from '../_shared/kaki/aiplanner/steps.ts';
import { splitStart } from '../_shared/kaki/aiplanner/start.ts';
import { requirementsSchema, type Candidate } from '../_shared/kaki/aiplanner/types.ts';
import { estimatedCostUsd } from '../_shared/kaki/aiplanner/llm.ts';
import { handler, HttpError, parseBody, serviceClient, sha256Hex } from '../_shared/http.ts';
import { ownTaste, plannerCache, plannerDeps, recordCosts } from '../_shared/planner.ts';
import { chosenSchema, guestOrUser, recordRun } from '../_shared/planner_http.ts';

/** Hangoutz's own limit, so a stuck page cannot plan for ever. Google has separate ones. */
const DAILY_PLANS = 200;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const bodySchema = z
  .object({
    text: z.string().trim().max(600),
    /** Places they chose already: every one is in the plan, and only the gaps are searched for. */
    around: z.array(chosenSchema).max(MAX_AROUND).optional(),
    /** A plan someone shared: its stops in its order (ADR-069). */
    shared: z
      .object({
        timeOfDay: z.enum(['morning', 'afternoon', 'evening', 'any']),
        stops: z
          .array(
            z.object({
              kind: z.enum(['breakfast', 'lunch', 'dinner', 'food', 'movie', 'activity']),
              minutes: z.number().int().min(15).max(720),
              candidate: chosenSchema.optional(),
              google: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/).optional(), // prettier-ignore
            }),
          )
          .min(1)
          .max(MAX_SHARED),
      })
      .optional(),
    /** The day as rows: what, and where if they said. Read by fixed rules, never by a model. */
    steps: z
      .array(
        z.object({
          what: z.string().trim().min(2).max(120),
          where: z.string().trim().max(80).nullish(),
          /** "Outdoors, with showers". Read by fixed rules; never logged, hashed or sent to a model. */
          note: z.string().trim().max(160).nullish(),
        }),
      )
      .max(8)
      .optional(),
    frame: z
      .object({
        startTime: hhmm.nullish(),
        endTime: hhmm.nullish(),
        budget: z.number().min(0).max(1000).nullish(),
        budgetFrom: z.number().min(0).max(1000).nullish(),
        group: z.number().int().min(1).max(30).nullish(),
      })
      .optional(),
    /** Towns or stations the others set off from: for this plan only, never stored or logged. */
    others: z.array(z.string().trim().min(2).max(60)).max(11).optional(),
    /** A town, an MRT station or a postal code. */
    start: z.string().trim().max(80).nullish(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    groupId: z.string().uuid().nullish(),
    /** No one to answer a question (benchmarks): use the default date and say so. */
    unattended: z.boolean().optional(),
  })
  .refine((b) => b.text.length >= 3 || !!b.steps?.length || !!b.around?.length || !!b.shared, {
    message: 'say what you want to do',
  });

Deno.serve(
  handler(async (req) => {
    const { userId, db, may } = await guestOrUser(req);
    const body = await parseBody(req, bodySchema);
    if (!(await may('plans')))
      throw new HttpError(
        429,
        'That is all the planning a guest gets in a day. Make a free account to carry on.',
      );

    // Cheap daily-limit check before any outside call; record_ai_plan_run enforces it again.
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const done = userId
      ? await db
          .from('plan_generations')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('kind', 'full')
          .gte('created_at', since)
      : { count: 0 };
    if ((done.count ?? 0) >= DAILY_PLANS)
      throw new HttpError(429, 'That is 200 plans in a day. Take a break and try again tomorrow.');

    const startedAt = Date.now();
    const deps = {
      ...plannerDeps(db, {
        userId,
        groupId: userId ? (body.groupId ?? null) : null,
        google: await may('google'),
      }),
      ...(userId ? { taste: await ownTaste(db) } : { friends: async () => [] }),
    };
    // Only a model's reading is cached: the rule parser is free, and a cache would hide its fixes.
    // Bump the version when the prompt or the schema changes.
    // Words that hold anything private are neither hashed nor cached: a six-digit code can be guessed
    // back from its hash.
    const rows = body.steps?.length ? body.steps : null;
    const said = splitStart(
      rows ? rows.map((r) => (r.where ? `${r.what} at ${r.where}` : r.what)).join(', ') : body.text,
      body.start,
    );
    const hash = await sha256Hex(`ai_v7:${said.publicText ?? 'private'}`);
    const cache = plannerCache(serviceClient());
    const cacheKey = `parse:${hash}:${deps.now.toISOString().slice(0, 10)}`;

    // Parse (cached): requirements only, which are our own structured text, never Google content.
    let parsed: Awaited<ReturnType<typeof parseRequest>>;
    const hit = requirementsSchema.safeParse(
      deps.llm && said.publicText && !rows ? await cache.get(cacheKey) : null,
    );
    if (hit.success)
      parsed = { req: hit.data, parser: 'rules', usage: { tokensIn: 0, tokensOut: 0 } };
    else if (rows)
      parsed = {
        req: requirementsFromSteps(rows, deps.now, body.frame),
        parser: 'rules',
        usage: { tokensIn: 0, tokensOut: 0 },
      };
    else if (!said.text.trim())
      parsed = { req: NOTHING_ASKED, parser: 'rules', usage: { tokensIn: 0, tokensOut: 0 } };
    else {
      parsed = await parseRequest(said.text, deps).catch((e: unknown) => {
        throw e instanceof UnreadableRequest ? new HttpError(422, e.message) : e;
      });
      if (parsed.parser === 'model' && said.publicText)
        await cache.set(cacheKey, parsed.req, 86_400);
    }
    const usedModel = parsed.parser === 'model';
    const costUsd =
      usedModel && deps.llm
        ? estimatedCostUsd(deps.llm, parsed.usage, Deno.env.get('PLANNER_LLM_PAID') !== 'yes')
        : 0;

    const requirements = {
      ...withFrame(parsed.req, body.frame),
      ...(body.date ? { date: body.date } : {}),
    };
    const question = questionFor(requirements, deps.now);
    if (question && !body.unattended) {
      if (usedModel && userId)
        await recordRun(db, {
          kind: 'partial',
          hash,
          usedModel,
          model: deps.llm?.model ?? null,
          usage: parsed.usage,
          googleCalls: 0,
          costUsd,
          verdict: null,
        });
      return { kind: 'question', requirements, question, parser: parsed.parser };
    }

    const result = await buildPlan(
      requirements,
      deps,
      undefined,
      said.start,
      (body.around ?? []) as unknown as Candidate[],
      body.shared as unknown as SharedDay | undefined,
      body.others,
    );
    if (userId)
      await recordRun(db, {
        kind: 'full',
        hash,
        usedModel,
        model: usedModel ? (deps.llm?.model ?? null) : null,
        usage: parsed.usage,
        googleCalls: deps.budget.used,
        costUsd,
        verdict: result.verdict.status,
      });
    await recordCosts({ ...deps.calls, google: deps.budget.used }, costUsd, startedAt);
    // What we could not find goes on Radar's list: the thing itself and a count, never the person or
    // where they were. The database drops anything longer than a plain name.
    const asked = new Map(requirements.slots.map((x) => [x.id, x]));
    await Promise.allSettled(
      result.plan.unfilled.slice(0, 3).flatMap(({ slotId }) => {
        const x = asked.get(slotId);
        // A place they typed can be anywhere, even an address, so it is never noted down.
        const q = x?.venue ? null : (x?.query ?? x?.dish);
        return q ? [db.rpc('note_missing', { p_words: q })] : [];
      }),
    );
    return {
      ...result,
      parser: parsed.parser,
      // What was cached and what was fetched live, for the report and the "sources" sheet.
      caching: {
        parse: hit.success ? 'cached (24h)' : 'parsed now',
        googlePlaces: 'live only; place ids kept, nothing else stored',
        overpass: deps.osm ? 'cached 7 days' : 'off',
      },
    };
  }),
);
