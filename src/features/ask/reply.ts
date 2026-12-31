import { ACTIVITY_BY_KEY, type aiPlanner, type Ask } from '@kaki/shared';

import { formatDistance } from '@/features/places/nearMe';

const quoted = (s: string) => `“${s.trim()}”`;
const listed = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`); // prettier-ignore

/**
 * What it says back, plainly: how many we know, how far, and what we could not do. Never "here you
 * go" over something else (ADR-100).
 */
export function replyTo(p: {
  ask: Ask;
  read: aiPlanner.VibeRead;
  total: number;
  shown: number;
  none: boolean;
  similar: number;
  priced: boolean;
  /** Metres to the closest of the thing itself, when we know where they are. */
  nearest: number | null;
  /** "you", "Bugis", "all of you". */
  whom: string | null;
}): string {
  const { ask, read, total, shown, none, similar, nearest, whom } = p;
  const want = ask.want;
  const kinds = listed(read.activities.slice(0, 4).flatMap((k) => ACTIVITY_BY_KEY.get(k)?.label.toLowerCase() ?? [])); // prettier-ignore
  const switches = [ask.cheap && 'cheaper', ask.sky === 'in' && 'indoors', ask.sky === 'out' && 'outdoors', ask.noMall && 'not in a mall'].filter(Boolean) as string[]; // prettier-ignore
  if (!shown)
    return switches.length
      ? `Nothing I know is ${quoted(want)} and ${listed(switches)}. Take one of those off and I’ll look again.`
      : `I don’t know a place for ${quoted(want)} yet, and I won’t guess. Try other words, or let me look further than my own list.`;
  const price = !p.priced ? ' I don’t have prices for these, so check before you go.' : ask.cheap ? ' These usually cost less, but I don’t have exact prices.' : ''; // prettier-ignore
  if (none)
    return `I don’t know a place for ${quoted(want)} yet. The closest I have is ${kinds || 'below'}, so everything here is only similar.${price}`;
  const far = nearest != null && whom ? `${formatDistance(nearest)} from ${whom}` : null;
  if (read.how === 'ai')
    return `I took ${quoted(want)} as ${kinds}. Tell me if that’s off.${price}`;
  if (read.how === 'feeling') return `For ${quoted(want)} I’d go with ${kinds}.${price}`;
  if (total === 1)
    return `I know only one place in Singapore for ${quoted(want)}${far ? `, ${far}` : ''}. If you really want it, that’s the trip.${similar ? ' The rest are only similar.' : ''}${price}`;
  if (total <= 6)
    return `Only ${total} places in Singapore that I know of for ${quoted(want)}${far ? `. The closest is ${far}` : ''}, so it can be worth the trip.${similar ? ' After those, similar ones.' : ''}${price}`;
  const how = whom === 'whoever is furthest' ? 'The fairest trip for all of you comes first.' : whom ? `The best match closest to ${whom} comes first.` : 'Tick “Near me” and I’ll put the closest first.'; // prettier-ignore
  return `I know ${total} places for ${quoted(want)}. ${how}${nearest != null && nearest > 4000 && far ? ` The closest is ${far}.` : ''}${price}`;
}
