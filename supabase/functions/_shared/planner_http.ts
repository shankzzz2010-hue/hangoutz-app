/** Shared request handling for the AI planner functions: auth, rate limit, run log. */
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError, rpcError, serviceClient } from './http.ts';
import { requirementsSchema } from './kaki/aiplanner/types.ts';
import type { Plan } from './kaki/aiplanner/types.ts';
import type { Usage } from './kaki/aiplanner/llm.ts';

/** 20 planner calls a minute per person on top of the daily limits in record_ai_plan_run(). */
export async function plannerRateLimit(userId: string): Promise<void> {
  const { data: ok, error } = await serviceClient().rpc('hit_rate_limit', {
    p_key: `planner:${userId}`,
    p_max: 20,
    p_window_seconds: 60,
  });
  if (error) throw rpcError(error);
  if (!ok) throw new HttpError(429, 'Slow down a little and try again.');
}

export async function recordRun(
  db: SupabaseClient,
  args: {
    kind: 'full' | 'partial';
    hash: string;
    usedModel: boolean;
    model: string | null;
    usage: Usage;
    googleCalls: number;
    costUsd: number;
    verdict: string | null;
    planId?: string | null;
  },
): Promise<void> {
  const { error } = await db.rpc('record_ai_plan_run', {
    p_kind: args.kind,
    p_hash: args.hash,
    p_provider: args.usedModel ? 'ai' : 'ranker',
    p_plan: args.planId ?? null,
    p_model: args.model,
    p_tokens_in: args.usage.tokensIn,
    p_tokens_out: args.usage.tokensOut,
    p_google_calls: args.googleCalls,
    p_cost: args.costUsd,
    p_verdict: args.verdict,
  });
  if (error) throw rpcError(error);
}

/**
 * The draft plan the app sends back for an edit. It only ever returns to the same caller and is
 * never written to the database from here, so a shape check is enough; saving goes through the
 * plan RPCs, which check permissions themselves.
 */
export const draftSchema = z.object({
  requirements: requirementsSchema.extend({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  plan: z
    .object({
      stops: z
        .array(z.object({ id: z.string(), slotId: z.string().nullable() }).passthrough())
        .max(12),
      legs: z.array(z.unknown()).max(14),
      unfilled: z.array(z.object({ slotId: z.string() }).passthrough()).max(12),
    })
    .passthrough(),
  planId: z.string().uuid().nullish(),
});
/**
 * A place the person chose (an option card, or one from their own draft), sent back by the app. It
 * only ever returns to the same person; saving goes through the plan functions.
 */
export const chosenSchema = z
  .object({
    id: z.string().min(3).max(320),
    provider: z.enum(['google_places', 'mall_directory', 'catalogue', 'osm', 'overture', 'event', 'fixture']), // prettier-ignore
    providerId: z.string().min(1).max(320),
    name: z.string().min(1).max(200),
    category: z.enum(['restaurant', 'food_court', 'cafe', 'cinema', 'activity', 'park', 'museum', 'shopping', 'library', 'other']), // prettier-ignore
    lat: z.number().min(1.1).max(1.5),
    lng: z.number().min(103.5).max(104.2),
    address: z.string().max(300).nullable(),
    cuisine: z.array(z.string().max(60)).max(12),
    prov: z.object({ source: z.string(), status: z.string() }).passthrough(),
  })
  .passthrough();

export type Draft = { requirements: z.infer<typeof draftSchema>['requirements']; plan: Plan };
