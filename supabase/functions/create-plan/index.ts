// create-plan: validates the timeline with the shared zod schema, then creates the plan, its
// stops and the organiser's "yes" through the create_timeline_plan RPC as the caller (so checks
// like "only invite friends" run with their identity).
import { createPlanSchema } from '../_shared/kaki/schemas.ts';
import {
  handler,
  HttpError,
  parseBody,
  requireUser,
  rpcError,
  userClient,
} from '../_shared/http.ts';

Deno.serve(
  handler(async (req) => {
    await requireUser(req);
    const input = await parseBody(req, createPlanSchema);
    const { data, error } = await userClient(req).rpc('create_timeline_plan', {
      p_title: input.title,
      p_vote_deadline: input.vote_deadline,
      p_budget_max: input.budget_max,
      p_group_id: input.group_id,
      p_invitee_ids: input.invitee_ids,
      p_stops: input.stops,
      p_guest_list_mode: input.guest_list_mode,
      // Sent only when used, so this keeps working before migration 20261223000002.
      ...(input.kind !== 'scheduled' || input.choices.length
        ? { p_kind: input.kind, p_choices: input.choices }
        : {}),
    });
    if (error) throw rpcError(error);
    const row = (data as { id: string; share_code: string }[])[0];
    if (!row) throw new HttpError(500, 'Could not create the plan');
    return row;
  }),
);
