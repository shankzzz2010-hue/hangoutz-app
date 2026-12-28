/**
 * Shared plumbing for every edge function: CORS, JSON responses, Supabase clients and the
 * guest-token hash. The service-role key exists only here, on the server (spec 9).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { reportError } from './sentry.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** A message the app may show the user as-is. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Service-role client: bypasses RLS. Only for the security-definer RPCs revoked from clients. */
export function serviceClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
}

/** A client acting as the caller, so RLS and auth.uid() apply exactly as in the app. */
export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get('Authorization') ?? '';
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
}

/** The signed-in user's id, or null for anonymous calls (the anon key is not a user). */
export async function callerId(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token || token === ANON_KEY) return null;
  const { data, error } = await serviceClient().auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

/** A client with no one signed in: it sees what any visitor to the website sees. */
export function visitorClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
}

/** True only for the app's own public key. A login that has run out is not a guest. */
export function isPublicKey(token: string): boolean {
  if (!token || token === ANON_KEY || token.startsWith('sb_publishable_')) return true;
  try {
    const part = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(part)) as { role?: string }).role === 'anon';
  } catch {
    return false;
  }
}

export async function requireUser(req: Request): Promise<string> {
  const id = await callerId(req);
  if (!id) throw new HttpError(401, 'Please sign in again');
  return id;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Supabase's edge runs behind Cloudflare, which sets cf-connecting-ip itself; the first
// x-forwarded-for entry can be written by the client, so it is only a fallback.
export function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  const raw = await req.json().catch(() => {
    throw new HttpError(400, 'Request body must be JSON');
  });
  const r = schema.safeParse(raw);
  if (!r.success) throw new HttpError(400, r.error.issues[0]?.message ?? 'Invalid request');
  return r.data;
}

/** Postgres errors raised by our RPCs carry readable messages; surface those, hide the rest. */
export function rpcError(error: { code?: string; message: string }): HttpError {
  const readable = ['22023', '42501', 'P0002', '23505', '54000'];
  if (error.code && readable.includes(error.code)) {
    const msg = error.message.charAt(0).toUpperCase() + error.message.slice(1);
    return new HttpError(error.code === '42501' ? 403 : error.code === '54000' ? 429 : 400, msg);
  }
  console.error('rpc error', error.code, error.message);
  return new HttpError(500, 'Something went wrong on our side. Please try again.');
}

/** Wraps a handler with CORS preflight, POST-only and error-to-JSON handling. */
export function handler(
  fn: (req: Request) => Promise<unknown>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
    try {
      return json(await fn(req));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      await reportError(e, new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? 'unknown');
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  };
}
