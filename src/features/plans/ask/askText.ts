import type { PlanAsk, PlanAudience } from '@/lib/backend';

import { formatDay, formatTime, sgStartOfDay } from '../time';

/** "Tonight, 7:30pm", "Tomorrow, 3pm", "Sat 27 Dec, 3pm", or that nobody has picked a time. */
export function askWhen(iso: string | null, now: number): string {
  if (!iso) return 'Any time, not decided';
  const at = new Date(iso);
  const days = Math.round(
    (sgStartOfDay(at).getTime() - sgStartOfDay(new Date(now)).getTime()) / 86_400_000,
  );
  const evening = (at.getTime() - sgStartOfDay(at).getTime()) / 3_600_000 >= 18;
  const day =
    days === 0 ? (evening ? 'Tonight' : 'Today') : days === 1 ? 'Tomorrow' : formatDay(at);
  return `${day}, ${formatTime(at)}`;
}

/** Who your own message went to. Never shown to the people who got it. */
export function audienceLabel(a: PlanAudience | null): string {
  if (a === 'friends') return 'Sent to all friends';
  if (a === 'close') return 'Sent to close friends';
  if (a === 'group') return 'Sent to this group';
  return 'Sent to the friends you picked';
}

/** The sender counts themselves in, so "in" starts at one. Never who. */
export function inLabel(ask: Pick<PlanAsk, 'inCount' | 'isMine'>): string {
  const others = Math.max(0, ask.inCount - 1);
  if (ask.isMine)
    return others ? `${others} ${others === 1 ? 'friend is' : 'friends are'} in` : 'No answers yet';
  return ask.inCount <= 1 ? 'Be the first to say yes' : `${ask.inCount} in so far`;
}
