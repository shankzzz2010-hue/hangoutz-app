// get-plan-public: the no-login vote page's read. By share code only; returns titles, places,
// tallies and voter display names, never user ids or emails (spec 7.2).
import { z } from 'zod';

import { guestTokenSchema, shareCodeSchema } from '../_shared/kaki/schemas.ts';
import {
  clientIp,
  handler,
  HttpError,
  parseBody,
  rpcError,
  serviceClient,
  sha256Hex,
} from '../_shared/http.ts';

const body = z.object({ share_code: shareCodeSchema, guest_token: guestTokenSchema.optional() });

Deno.serve(
  handler(async (req) => {
    const input = await parseBody(req, body);
    const sb = serviceClient();
    // Generous: 120 reads / 10 min / IP. Stops share-code enumeration, not real use.
    const { data: ok, error: limitError } = await sb.rpc('hit_rate_limit', {
      p_key: `read:${await sha256Hex(clientIp(req))}`,
      p_max: 120,
      p_window_seconds: 600,
    });
    // Fail closed: if the limiter cannot answer, do not serve unlimited reads.
    if (limitError) throw rpcError(limitError);
    if (!ok) throw new HttpError(429, 'Too many requests. Wait a few minutes.');
    const hash = input.guest_token ? await sha256Hex(input.guest_token) : null;
    const { data, error } = await sb.rpc('get_plan_public', {
      p_share_code: input.share_code,
      p_guest_hash: hash,
    });
    if (error) throw rpcError(error);
    return data ?? null;
  }),
);
