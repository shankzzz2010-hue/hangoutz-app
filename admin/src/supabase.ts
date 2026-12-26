'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const configured = !!(url && anon);

/** Browser client with the anon key + the admin's session. RLS decides what it may change. */
export const sb: SupabaseClient = configured
  ? createClient(url, anon)
  : (null as unknown as SupabaseClient); // never used: AdminGate shows setup help instead

export const PHOTO_BUCKET = 'place-photos';

export function photoUrl(path: string | null): string | null {
  return path ? sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl : null;
}
