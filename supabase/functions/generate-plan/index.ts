// generate-plan (master overhaul, phase 5; ADR-055): turns the plan wizard's answers into a plan.
//
//   1. validate the answers (shared zod schema)
//   2. same answers in the last 24 hours -> the cached plan, no new generation counted
//   3. candidates from plan_candidates() as the caller (hard filters, RLS on hearts)
//   4. deterministic ranking and itinerary (packages/shared/src/planner.ts)
//   5. if a model is configured: the top 40 candidates and the draft go to the model, and its
//      answer is only used if validateGeneratedPlan accepts it (no invented venues, costs or times)
//   6. record_plan_generation() enforces 200 plans a day and logs provider and tokens
//
// The model is optional. Set PLAN_AI_PROVIDER ("anthropic" or "openai"), PLAN_AI_KEY and,
// optionally, PLAN_AI_MODEL as function secrets (Anthropic default: claude-opus-5-5; a cheaper
// model such as claude-haiku-5-5 is the founder's choice to set here). Without them the ranker's plan is returned.
// Adding a model is a paid service: estimate the cost and get the founder's approval first.
import Anthropic from '@anthropic-ai/sdk';

import {
  buildPlan,
  candidateFromRow,
  modelPrompt,
  plannerRequestHash,
  plannerInputSchema,
  validateGeneratedPlan,
  type CandidateRow,
  type GeneratedPlan,
  type PlannerInput,
  type RankedCandidate,
} from '../_shared/kaki/planner.ts';
import {
  handler,
  HttpError,
  parseBody,
  requireUser,
  rpcError,
  userClient,
} from '../_shared/http.ts';

const SINGAPORE = { lat: 1.3521, lng: 103.8198 };

function namedPlaces(input: PlannerInput): string[] {
  const out = new Set<string>();
  for (const a of input.activities ?? []) {
    const w = a.where?.trim();
    if (w && w.length >= 3) out.add(w);
  }
  return [...out].slice(0, 3);
}

/** A point for a place or area the person named, from the public catalogue (names only). */
async function findPoint(
  db: ReturnType<typeof userClient>,
  where: string,
): Promise<{ lat: number; lng: number } | null> {
  const q = where.replace(/[%_\\,()*]/g, ' ').trim();
  if (q.length < 3) return null;
  for (const col of ['name', 'area'] as const) {
    const r = await db
      .from('places')
      .select('lat, lng')
      .eq('status', 'active')
      .ilike(col, `%${q}%`)
      .not('lat', 'is', null)
      .limit(1);
    const row = (r.data as { lat: number | null; lng: number | null }[] | null)?.[0];
    if (row && row.lat != null && row.lng != null) return { lat: row.lat, lng: row.lng };
  }
  return null;
}

type ModelAnswer = {
  json: unknown;
  model: string;
  tokensIn: number | null;
  tokensOut: number | null;
};

async function askModel(
  provider: string,
  key: string,
  model: string | undefined,
  input: PlannerInput,
  candidates: readonly RankedCandidate[],
  draft: GeneratedPlan,
): Promise<ModelAnswer> {
  const prompt = modelPrompt(input, candidates, draft);
  if (provider === 'anthropic') {
    const m = model ?? 'claude-opus-5-5';
    const client = new Anthropic({ apiKey: key, timeout: 25_000, maxRetries: 1 });
    // Server-side refusal fallback: a declined request is re-run on a fallback model in the
    // same call. The answer is still validated against the candidates below.
    const res = await client.beta.messages.create({
      model: m,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
    });
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') {
      throw new Error(`model stopped: ${res.stop_reason}`);
    }
    let text = '';
    for (const block of res.content) if (block.type === 'text') text += block.text;
    return {
      json: JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)),
      model: res.model,
      tokensIn: res.usage.input_tokens,
      tokensOut: res.usage.output_tokens,
    };
  }
  if (provider === 'openai') {
    const m = model ?? 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(20_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: m,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model ${res.status}`);
    const body = await res.json();
    return {
      json: JSON.parse(body.choices?.[0]?.message?.content ?? 'null'),
      model: m,
      tokensIn: body.usage?.prompt_tokens ?? null,
      tokensOut: body.usage?.completion_tokens ?? null,
    };
  }
  throw new Error(`unknown provider ${provider}`);
}

Deno.serve(
  handler(async (req) => {
    await requireUser(req);
    const input = await parseBody(req, plannerInputSchema);
    const db = userClient(req);
    const hash = await plannerRequestHash(input);

    const cached = await db.rpc('cached_plan_generation', { p_hash: hash });
    if (!cached.error && cached.data) return { plan: cached.data, cached: true };

    const allowance = await db.rpc('plan_generation_allowance', { p_plan: null });
    if (allowance.error) throw rpcError(allowance.error);
    const used = (allowance.data as { today_used: number; today_limit: number } | null) ?? null;
    if (used && used.today_used >= used.today_limit) {
      throw new HttpError(429, 'That is 200 plans in a day. Take a break and try again tomorrow.');
    }

    const origin = input.origin ?? SINGAPORE;
    const around = async (at: { lat: number; lng: number }) => {
      const rows = await db.rpc('plan_candidates', {
        p_lat: at.lat,
        p_lng: at.lng,
        p_max_km: null,
        p_date: input.date,
        p_weather: null,
        p_cost_bands: null,
      });
      if (rows.error) throw rpcError(rows.error);
      return rows.data as CandidateRow[];
    };
    // plan_candidates() returns the 120 nearest to one point, so a place the person named across
    // town would never reach the planner. Also take candidates around each named place or area
    // (looked up in the public catalogue by name), then merge without duplicates.
    const lists = [await around(origin)];
    for (const where of namedPlaces(input)) {
      const hit = await findPoint(db, where);
      if (hit) lists.push(await around(hit));
    }
    const seen = new Set<string>();
    const candidates = lists
      .flat()
      .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
      .map(candidateFromRow);
    const built = buildPlan(candidates, input);
    if (!built.ok) return { plan: null, rejected: built.rejected };

    let plan = built.plan;
    let provider = 'ranker';
    let model: string | null = null;
    let tokensIn: number | null = null;
    let tokensOut: number | null = null;
    const ai = Deno.env.get('PLAN_AI_PROVIDER');
    const key = Deno.env.get('PLAN_AI_KEY');
    if (ai && key) {
      try {
        const top = built.candidates.slice(0, 40);
        const answer = await askModel(ai, key, Deno.env.get('PLAN_AI_MODEL'), input, top, plan);
        tokensIn = answer.tokensIn;
        tokensOut = answer.tokensOut;
        model = answer.model;
        const checked = validateGeneratedPlan(answer.json, input, top);
        if (checked.ok) {
          plan = checked.plan;
          provider = ai;
        } else {
          console.warn('model plan rejected', checked.errors.slice(0, 5));
        }
      } catch (e) {
        console.warn('model unavailable, using the ranker', String(e));
      }
    }

    const logged = await db.rpc('record_plan_generation', {
      p_kind: 'full',
      p_hash: hash,
      p_provider: provider,
      p_plan: null,
      p_model: model,
      p_tokens_in: tokensIn,
      p_tokens_out: tokensOut,
      p_result: plan,
    });
    if (logged.error) throw rpcError(logged.error);
    return { plan, cached: false };
  }),
);
