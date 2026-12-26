import { createClient } from '@supabase/supabase-js';
import { geocode, onemapToken } from '@kaki/shared';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Server-only: keeps the OneMap login out of the browser. Callers must send their Supabase
 * access token, and must be in `admins` (checked with their own token, so RLS applies).
 */
let cached: { token: string; at: number } | null = null;
const TOKEN_TTL_MS = 2 * 86_400_000; // OneMap tokens last 3 days; refresh well before.

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.ONEMAP_EMAIL;
  const password = process.env.ONEMAP_PASSWORD;
  if (!url || !anon)
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 500 });
  if (!email || !password) {
    return NextResponse.json(
      { error: 'Add ONEMAP_EMAIL and ONEMAP_PASSWORD to admin/.env.local' },
      { status: 500 },
    );
  }

  const auth = req.headers.get('authorization') ?? '';
  const sb = createClient(url, anon, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: user } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!user.user) return NextResponse.json({ error: 'Sign in again' }, { status: 401 });
  const { data: admin } = await sb
    .from('admins')
    .select('user_id')
    .eq('user_id', user.user.id)
    .maybeSingle();
  if (!admin) return NextResponse.json({ error: 'Admins only' }, { status: 403 });

  const { query } = (await req.json().catch(() => ({}))) as { query?: string };
  if (!query || query.trim().length < 3)
    return NextResponse.json({ error: 'Type an address or postal code' }, { status: 400 });

  try {
    if (!cached || Date.now() - cached.at > TOKEN_TTL_MS) {
      cached = { token: await onemapToken(email, password), at: Date.now() };
    }
    const hit = await geocode(query, cached.token);
    if (!hit)
      return NextResponse.json(
        { error: 'OneMap found nothing for that. Try the postal code.' },
        { status: 404 },
      );
    return NextResponse.json(hit);
  } catch (e) {
    cached = null;
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'OneMap failed' },
      { status: 502 },
    );
  }
}
