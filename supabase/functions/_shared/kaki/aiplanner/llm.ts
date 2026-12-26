// GENERATED from packages/shared/src/aiplanner/llm.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The model adapter. The model has one job: put a messy request into plain words (read.ts), which
 * are checked against the text. Any failure falls back to the rule parser. Model text is never
 * shown as fact.
 *
 * Providers: `mock` (tests and the benchmark), `workers_ai` (free allowance), `openai` (off: refuses
 * to run). The Gemini API is not used: its terms bar apps likely to be used by under-18s.
 */
import { z } from 'zod';

export type Usage = { tokensIn: number; tokensOut: number };
export type StructuredPrompt = { system: string; user: string; maxOutputTokens: number };

export interface LlmProvider {
  readonly name: 'mock' | 'workers_ai' | 'openai';
  readonly model: string;
  /** Raw JSON text for the prompt; `generateStructured` validates it. */
  complete(prompt: StructuredPrompt, jsonSchema: unknown): Promise<{ text: string } & Usage>;
}

export const MAX_INPUT_CHARS = 6_000;
export const MAX_OUTPUT_TOKENS = 1_200;

export class LlmError extends Error {}

export async function generateStructured<T>(
  provider: LlmProvider,
  schema: z.ZodType<T>,
  prompt: StructuredPrompt,
  attempts = 2,
): Promise<{ value: T } & Usage> {
  if (prompt.user.length > MAX_INPUT_CHARS) throw new LlmError('Request is too long');
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: 'any' });
  let usage: Usage = { tokensIn: 0, tokensOut: 0 };
  let lastError = '';
  for (let attempt = 0; attempt < attempts; attempt++) {
    const r = await provider.complete(
      {
        ...prompt,
        maxOutputTokens: Math.min(prompt.maxOutputTokens, MAX_OUTPUT_TOKENS),
        user:
          attempt === 0
            ? prompt.user
            : `${prompt.user}\n\nYour last answer was invalid (${lastError}). Answer with JSON that matches the schema exactly.`,
      },
      jsonSchema,
    );
    usage = { tokensIn: usage.tokensIn + r.tokensIn, tokensOut: usage.tokensOut + r.tokensOut };
    let parsed: unknown;
    try {
      parsed = JSON.parse(r.text);
    } catch {
      lastError = 'not JSON';
      continue;
    }
    const ok = schema.safeParse(parsed);
    if (ok.success) return { value: ok.data, ...usage };
    lastError = ok.error.issues[0]?.message ?? 'schema mismatch';
  }
  throw Object.assign(new LlmError(`The model's answer was invalid: ${lastError}`), {
    usage,
  });
}

/** Deterministic fixtures keyed by a substring of the user prompt. Unknown prompts get `fallback`. */
export function mockProvider(
  fixtures: Array<{ when: string; text: string }>,
  fallback = '{}',
): LlmProvider & { calls: number } {
  const p = {
    name: 'mock' as const,
    model: 'mock-1',
    calls: 0,
    async complete(prompt: StructuredPrompt) {
      p.calls++;
      const hit = fixtures.find((f) => prompt.user.includes(f.when));
      const text = hit?.text ?? fallback;
      return {
        text,
        tokensIn: Math.ceil((prompt.system.length + prompt.user.length) / 4),
        tokensOut: Math.ceil(text.length / 4),
      };
    },
  };
  return p;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Chosen by eval/reading.mts on 2026-12-23. MIT licence, and it runs on the free plan. */
export const WORKERS_AI_MODEL = '@cf/zai-org/glm-4.7-flash';
/** Neurons per million tokens (in, out), from Cloudflare's pricing page, read 2026-12-23. */
export const WORKERS_AI_NEURONS: Record<string, [number, number]> = {
  '@cf/zai-org/glm-4.7-flash': [5_500, 36_400],
  '@cf/openai/gpt-oss-20b': [18_182, 27_273],
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [31_876, 50_488],
  '@cf/ibm-granite/granite-4.0-h-micro': [1_542, 10_158],
};
export const neuronsFor = (model: string, u: Usage): number => {
  const [i, o] = WORKERS_AI_NEURONS[model] ?? [35_000, 70_000];
  return Math.ceil((u.tokensIn * i + u.tokensOut * o) / 1_000_000);
};

/**
 * Cloudflare Workers AI through our own Pages Function (functions/api/planner-ai.ts), which holds
 * the AI binding: no Cloudflare token leaves Cloudflare. `allow` takes neurons from the day's 80%
 * allowance first, so the free 10,000 is never passed.
 */
export function workersAiProvider(
  opts: {
    url: string;
    secret: string;
    model?: string;
    allow?: (neurons: number) => Promise<boolean>;
  },
  fetchFn: Fetch = fetch,
): LlmProvider {
  const model = opts.model ?? WORKERS_AI_MODEL;
  return {
    name: 'workers_ai',
    model,
    async complete(prompt, jsonSchema) {
      const most = neuronsFor(model, {
        tokensIn: Math.ceil((prompt.system.length + prompt.user.length) / 3),
        tokensOut: prompt.maxOutputTokens,
      });
      if (opts.allow && !(await opts.allow(most)))
        throw new LlmError("Today's free AI allowance is used up");
      const res = await fetchFn(opts.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${opts.secret}` },
        body: JSON.stringify({
          model,
          system: prompt.system,
          user: prompt.user,
          schema: jsonSchema,
          maxTokens: prompt.maxOutputTokens,
        }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!res.ok) throw new LlmError(`Workers AI ${res.status}`);
      const b = (await res.json()) as { text?: string; tokensIn?: number; tokensOut?: number };
      return { text: b.text ?? '', tokensIn: b.tokensIn ?? 0, tokensOut: b.tokensOut ?? 0 };
    },
  };
}

/** OpenAI stays off (paid). Selecting it is refused rather than silently billed. */
export function openaiProvider(): LlmProvider {
  return {
    name: 'openai',
    model: 'off',
    async complete() {
      throw new LlmError("OpenAI is switched off: paid providers need the owner's approval.");
    },
  };
}

/** On when PLANNER_LLM_PROVIDER=workers_ai; unset it and the fixed rules read everything. */
export function providerFromEnv(
  env: (k: string) => string | undefined,
  allow?: (neurons: number) => Promise<boolean>,
  fetchFn?: Fetch,
): LlmProvider | null {
  const name = env('PLANNER_LLM_PROVIDER');
  if (name === 'openai') return openaiProvider();
  const url = env('PLANNER_AI_URL');
  const secret = env('PLANNER_AI_SECRET');
  if (name !== 'workers_ai' || !url || !secret) return null;
  const model = env('PLANNER_LLM_MODEL');
  return workersAiProvider(
    { url, secret, ...(model ? { model } : {}), ...(allow ? { allow } : {}) },
    fetchFn,
  );
}

/** Cost in US dollars if it were billed ($0.011 per 1,000 neurons). Inside the free allowance: 0. */
export function estimatedCostUsd(provider: LlmProvider, usage: Usage, freeTier: boolean): number {
  if (provider.name === 'mock' || freeTier) return 0;
  return (neuronsFor(provider.model, usage) * 0.011) / 1000;
}

// Tool loop (section 7a) ------------------------------------------------------------------------------

export const toolStepSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('tool'),
    tool: z.enum([
      'search_places',
      'get_place_details',
      'calculate_route',
      'fetch_page',
      'search_web',
    ]),
    args: z.record(z.string(), z.union([z.string(), z.number()])),
  }),
  z.object({
    action: z.literal('final'),
    choices: z
      .array(
        z.object({
          slotId: z.string().max(40),
          candidateId: z.string().max(400),
          why: z.string().max(200),
        }),
      )
      .max(8),
  }),
]);
export type ToolStep = z.infer<typeof toolStepSchema>;
export type ToolRunner = (tool: Extract<ToolStep, { action: 'tool' }>) => Promise<unknown>;

/**
 * The model asks for tools until it returns its final choices. The server runs each tool; results
 * keep their source URL and checked time. Final choices must name candidates the tools or
 * retrieval returned: the caller drops any other id. Bounded by `maxSteps` and the token caps.
 */
export async function runToolLoop(
  provider: LlmProvider,
  system: string,
  task: string,
  runTool: ToolRunner,
  maxSteps = 6,
): Promise<{ choices: Extract<ToolStep, { action: 'final' }>['choices'] } & Usage> {
  let transcript = task;
  const usage: Usage = { tokensIn: 0, tokensOut: 0 };
  for (let step = 0; step < maxSteps; step++) {
    const r = await generateStructured(provider, toolStepSchema, {
      system,
      user: transcript.slice(-MAX_INPUT_CHARS),
      maxOutputTokens: 600,
    });
    usage.tokensIn += r.tokensIn;
    usage.tokensOut += r.tokensOut;
    if (r.value.action === 'final') return { choices: r.value.choices, ...usage };
    const result = await runTool(r.value).catch((e: unknown) => ({
      error: e instanceof Error ? e.message : 'tool failed',
    }));
    transcript += `\n\nTOOL ${r.value.tool}(${JSON.stringify(r.value.args)}) -> ${JSON.stringify(result).slice(0, 1500)}`;
  }
  throw Object.assign(new LlmError('The model did not finish within the step limit'), { usage });
}
