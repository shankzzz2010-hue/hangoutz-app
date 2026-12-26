// claim-guest: after sign-up, moves votes and hearts made as a web guest into the new
// account, matched by the guest token kept in that browser (spec 1, step 6).
import { claimGuestSchema } from '../_shared/kaki/schemas.ts';
import {
  handler,
  parseBody,
  requireUser,
  rpcError,
  serviceClient,
  sha256Hex,
} from '../_shared/http.ts';

Deno.serve(
  handler(async (req) => {
    const userId = await requireUser(req);
    const input = await parseBody(req, claimGuestSchema);
    const { data, error } = await serviceClient().rpc('claim_guest', {
      p_user: userId,
      p_guest_hash: await sha256Hex(input.guest_token),
    });
    if (error) throw rpcError(error);
    return data as { plans: number; hearts: number };
  }),
);
