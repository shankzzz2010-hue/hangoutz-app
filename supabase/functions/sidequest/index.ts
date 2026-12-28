// sidequest (ADR-087): "main character energy" to a few activities off our own list, for wording the
// app's own words cannot place. Friends' names and contact details are taken out first; the words are
// never logged, hashed or kept, and the answer is only ever keys from the list. No place is named.
import { z } from 'zod';

import { askVibes, MAX_QUESTS, MAX_VIBE } from '../_shared/kaki/aiplanner/vibe.ts';
import { handler, parseBody } from '../_shared/http.ts';
import { plannerDeps } from '../_shared/planner.ts';
import { guestOrUser } from '../_shared/planner_http.ts';

const bodySchema = z.object({
  lines: z.array(z.string().trim().max(MAX_VIBE)).min(1).max(MAX_QUESTS),
});

Deno.serve(
  handler(async (req) => {
    const { userId, db, may } = await guestOrUser(req);
    const { lines } = await parseBody(req, bodySchema);
    if (!(await may('ai'))) return { reads: lines.map(() => null) };
    const deps = plannerDeps(db, { userId, groupId: null });
    // Without the names to take out there is no asking the model.
    const friends = userId ? await deps.friends?.().catch(() => null) : [];
    return { reads: friends ? await askVibes(lines, deps.llm, friends) : lines.map(() => null) };
  }),
);
