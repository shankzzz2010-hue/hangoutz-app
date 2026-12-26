import { page, type Ctx } from '../_lib/preview';

/**
 * A plan's link is a secret between friends, and chat apps keep copies of what they read here. So the
 * preview never says where, when or who: that is for whoever opens it.
 */
export const onRequestGet = (ctx: Ctx) =>
  page(ctx, async () => ({
    title: 'You’re invited to a plan',
    line: 'See what is on, say if you’re in, or suggest a change. No account needed.',
    image: `${new URL(ctx.request.url).origin}/og-plan.png`,
  }));
