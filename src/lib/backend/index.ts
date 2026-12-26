import { MRT_STATIONS } from '@kaki/shared';

import { supabaseConfig } from '../config';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

const stationNames = new Map(MRT_STATIONS.map((s) => [s.code, s.name]));

/**
 * The demo backend and its snapshot of places (about 600 KB) are left out of live builds. The
 * bundler fills in EXPO_PUBLIC_* values and drops the unused branch, which only works when the
 * variables are tested right here: keep this the same test as `supabaseConfig`, and keep demo.ts
 * out of every other import. `pnpm web:build` fails if the demo gets back in.
 */
const demo =
  process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
    ? null
    : // eslint-disable-next-line @typescript-eslint/no-require-imports -- must be conditional
      (require('./demo') as typeof import('./demo'));

/** The one backend the app talks to. Demo mode when no Supabase keys are configured. */
export const backend: Backend = supabaseConfig
  ? createSupabaseBackend(supabaseConfig)
  : demo!.createDemoBackend((code) => stationNames.get(code) ?? null);

export const isDemo = backend.mode === 'demo';
export { DEMO_CODE, DEMO_TOUR_EMAIL } from './demoAccount';
export * from './types';
