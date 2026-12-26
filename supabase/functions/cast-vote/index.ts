// cast-vote: what people do on a plan's web link, with or without an account: answer yes/no,
// suggest a change to the timeline, or agree/disagree with a suggestion.
// Guests are rate limited by hashed IP and hashed guest token: 30 requests / 10 minutes each.
import { planActionSchema } from '../_shared/kaki/schemas.ts';
import {
  callerId,
  clientIp,
  handler,
  HttpError,
  parseBody,
  rpcError,
  serviceClient,
  sha256Hex,
  userClient,
} from '../_shared/http.ts';

const LIMIT = 30;
const WINDOW_SECONDS = 600;

Deno.serve(
  handler(async (req) => {
    const input = await parseBody(req, planActionSchema);
    const a = input.action;

    // Signed-in app users act as themselves (auth.uid() applies).
    if (await callerId(req)) {
      const sb = userClient(req);
      const { data, error } =
        a.type === 'respond'
          ? await sb.rpc('respond_to_plan', { p_share_code: input.share_code, p_value: a.value })
          : a.type === 'suggest'
            ? await sb.rpc('suggest_plan_change', {
                p_share_code: input.share_code,
                p_kind: a.suggestion.kind,
                p_stop: 'stop_id' in a.suggestion ? a.suggestion.stop_id : null,
                p_proposed: 'proposed' in a.suggestion ? a.suggestion.proposed : null,
                p_note: a.suggestion.note,
              })
            : await sb.rpc('vote_plan_suggestion', {
                p_suggestion: a.suggestion_id,
                p_agree: a.agree,
              });
      if (error) throw rpcError(error);
      return { status: data ?? 'ok' };
    }

    if (!input.guest_token) throw new HttpError(400, 'Missing guest token');
    const sb = serviceClient();
    const tokenHash = await sha256Hex(input.guest_token);
    // IPs are hashed before they touch the database (PDPA: don't keep what we don't need).
    for (const key of [`vote:ip:${await sha256Hex(clientIp(req))}`, `vote:tok:${tokenHash}`]) {
      const { data: ok, error } = await sb.rpc('hit_rate_limit', {
        p_key: key,
        p_max: LIMIT,
        p_window_seconds: WINDOW_SECONDS,
      });
      if (error) throw rpcError(error);
      if (!ok) throw new HttpError(429, 'Too many requests from here. Try again in a few minutes.');
    }

    // The RPCs re-check everything: plan open, deadline, answered before suggesting, majority.
    const { data, error } =
      a.type === 'respond'
        ? await sb.rpc('respond_as_guest', {
            p_share_code: input.share_code,
            p_guest_hash: tokenHash,
            p_name: input.display_name ?? null,
            p_value: a.value,
          })
        : a.type === 'suggest'
          ? await sb.rpc('suggest_as_guest', {
              p_share_code: input.share_code,
              p_guest_hash: tokenHash,
              p_kind: a.suggestion.kind,
              p_stop: 'stop_id' in a.suggestion ? a.suggestion.stop_id : null,
              p_proposed: 'proposed' in a.suggestion ? a.suggestion.proposed : null,
              p_note: a.suggestion.note,
            })
          : await sb.rpc('vote_suggestion_as_guest', {
              p_share_code: input.share_code,
              p_guest_hash: tokenHash,
              p_suggestion: a.suggestion_id,
              p_agree: a.agree,
            });
    if (error) throw rpcError(error);
    return { status: a.type === 'respond' ? 'ok' : data };
  }),
);
