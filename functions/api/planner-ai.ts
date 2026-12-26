/**
 * POST /api/planner-ai: the one door to Cloudflare Workers AI, for the plan-generate function only.
 * It runs on Cloudflare Pages with the AI binding, so no Cloudflare token exists outside
 * Cloudflare. The caller proves itself with a shared secret (PLANNER_AI_SECRET), and has already
 * removed personal details from the text and taken the call from the day's allowance. Nothing is
 * stored or logged here. On the free plan, calls past the daily 10,000 neurons fail, never bill.
 */
type Prompt = { system: string; user: string; maxOutputTokens: number };
type Env = {
  AI?: { run: (model: string, input: unknown) => Promise<unknown> };
  PLANNER_AI_SECRET?: string;
};

/** Compared in eval/reading.mts. Open licences (MIT, Apache 2.0), and on the free plan. */
export const MODELS = ['@cf/zai-org/glm-4.7-flash', '@cf/openai/gpt-oss-20b'];

export function aiInput(model: string, p: Prompt, schema: unknown) {
  return {
    messages: [
      { role: 'system', content: p.system },
      { role: 'user', content: p.user },
    ],
    max_tokens: p.maxOutputTokens,
    temperature: 0,
    response_format: { type: 'json_schema', json_schema: { name: 'answer', schema } },
    // Reading a sentence needs no long thinking, and thinking is paid for in time and neurons.
    ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
    ...(model.includes('glm') ? { chat_template_kwargs: { enable_thinking: false } } : {}),
  };
}

/** Models answer in one of two shapes: `response`, or OpenAI's `choices`. */
export function aiOutput(raw: unknown): { text: string; tokensIn: number; tokensOut: number } {
  const r = (raw ?? {}) as {
    response?: unknown;
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const body = r.response ?? r.choices?.[0]?.message?.content ?? '';
  return {
    text: (typeof body === 'string' ? body : JSON.stringify(body))
      .replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')
      .trim(),
    tokensIn: r.usage?.prompt_tokens ?? 0,
    tokensOut: r.usage?.completion_tokens ?? 0,
  };
}

async function sameSecret(a: string, b: string): Promise<boolean> {
  const hash = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]!), 0) === 0;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  if (!env.AI || !env.PLANNER_AI_SECRET || !(await sameSecret(given, env.PLANNER_AI_SECRET)))
    return json(404, { error: 'Not found' });
  const b = (await request.json().catch(() => null)) as {
    model?: string;
    system?: string;
    user?: string;
    schema?: unknown;
    maxTokens?: number;
  } | null;
  if (
    !b ||
    !MODELS.includes(b.model ?? '') ||
    typeof b.system !== 'string' ||
    typeof b.user !== 'string'
  )
    return json(400, { error: 'Bad request' });
  if (b.system.length + b.user.length > 8_000) return json(413, { error: 'Too long' });
  const prompt = {
    system: b.system,
    user: b.user,
    maxOutputTokens: Math.min(b.maxTokens ?? 700, 1_200),
  };
  try {
    return json(200, aiOutput(await env.AI.run(b.model!, aiInput(b.model!, prompt, b.schema))));
  } catch {
    return json(502, { error: 'The model did not answer' });
  }
}
