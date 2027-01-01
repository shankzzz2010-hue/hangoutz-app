import {
  ACTIVITY_BY_KEY,
  properWords,
  PUBLIC_HOLIDAYS,
  type aiPlanner,
  type Ask,
} from '@kaki/shared';

import { formatDistance } from '@/features/places/nearMe';

/** Their words back, but never a whole paragraph of them. */
const quoted = (s: string) => {
  const t = s.trim();
  return `“${t.length > 60 ? `${t.slice(0, 57).replace(/\s+\S*$/, '')}…` : t}”`;
};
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
  /** Likely shops, and none that says it has it. */
  might?: boolean;
  similar: number;
  /** A switch had to give way for there to be anything. */
  stretched?: string | null;
  /** Known to be open when they asked for it. */
  sureOpen?: number;
  /** The date in Singapore. */
  today?: string;
  priced: boolean;
  /** Metres to the closest of the thing itself, when we know where they are. */
  nearest: number | null;
  /** "you", "Bugis", "all of you". */
  whom: string | null;
  /** For a feeling: the sorts of place that came up, best first. */
  sorts?: readonly string[];
}): string {
  const { ask, read, total, shown, none, similar, nearest, whom } = p;
  const want = ask.want;
  const kinds = listed(read.activities.slice(0, 4).flatMap((k) => ACTIVITY_BY_KEY.get(k)?.label.toLowerCase() ?? [])); // prettier-ignore
  const switches = [ask.cheap && 'cheaper', ask.sky === 'in' && 'indoors', ask.sky === 'out' && 'outdoors', ask.noMall && 'not in a mall'].filter(Boolean) as string[]; // prettier-ignore
  // Only where or how was said ("near me", "somewhere indoors"): there is no wish to quote back.
  if (!want) {
    const how = switches.length ? ` that is ${listed(switches)}` : '';
    if (!shown) return `I don’t know anything${how}. Take a switch off or say what you feel like.`;
    const where = whom ? `, closest to ${whom} first` : '';
    return `Here is what I know${how}${where}. Say what you feel like and I’ll narrow it.`;
  }
  if (!shown)
    return switches.length
      ? `Nothing I know is ${quoted(want)} and ${listed(switches)}. Take one of those off and I’ll look again.`
      : `I don’t know a place for ${quoted(want)} yet, and I won’t guess. Try other words, or let me look further than my own list.`;
  // What nobody recorded is said, not left for them to find out at the door.
  const holiday = ask.open === 'now' && PUBLIC_HOLIDAYS[p.today ?? ''] ? ' It’s a public holiday, and most places don’t say if that changes their hours.' : ''; // prettier-ignore
  const then =
    ask.open === 'now' ? 'open now' : ask.open === 'allday' ? 'open 24 hours' : 'open then';
  const hours = ask.open == null ? '' : p.sureOpen ? ` ${p.sureOpen} of them ${p.sureOpen === 1 ? 'is' : 'are'} ${then} by the hours I have, and ${p.sureOpen === 1 ? 'it comes' : 'they come'} first. I don’t know the hours of the rest.${holiday}` : ` I don’t know which of these are ${then}, so check before you go.${holiday}`; // prettier-ignore
  const halal = /\bhalal\b/i.test(want) ? ' Halal certificates run out, so check the one on the wall.' : ''; // prettier-ignore
  const price = hours + halal + (!p.priced ? ' I don’t have prices for these, so check before you go.' : ask.cheap ? ' These usually cost less, but I don’t have exact prices.' : ''); // prettier-ignore
  if (none)
    return `I don’t have ${quoted(want)} itself, so here ${kinds ? `is the closest to it: ${kinds}` : 'are good places to go instead'}.${price}`;
  if (p.might)
    return `I can’t tell who has ${quoted(want)}. These ${total} are the likeliest places, so ring before you go.${price}`;
  if (p.stretched === 'how' && switches.length)
    return `I don’t know one that’s ${listed(switches)} too, so here are the closest for ${quoted(want)}.${price}`;
  const close = ask.reach === 'close' ? ' Keeping it close by.' : '';
  const far = nearest != null && whom ? `${formatDistance(nearest)} from ${whom}` : null;
  if (read.how === 'ai')
    return `I took ${quoted(want)} as ${kinds}. Tell me if that’s off.${price}`;
  // What is really on the page, never what we meant to look for (ADR-103).
  const sorts = listed((p.sorts ?? []).slice(0, 4).map((x) => (/^[A-Z][a-z]/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x))); // prettier-ignore
  if (read.how === 'feeling')
    return sorts
      ? `I know ${total} places that give you ${quoted(want)}: ${sorts}${(p.sorts ?? []).length > 4 ? ', and more' : ''}.${price}${close}`
      : `For ${quoted(want)} I’d go with ${kinds}.${price}`;
  if (total === 1)
    return `I know only one place in Singapore for ${quoted(want)}${far ? `, ${far}` : ''}. If you really want it, that’s the trip.${similar ? ' The rest are only similar.' : ''}${price}`;
  if (total <= 6)
    return `Only ${total} places in Singapore that I know of for ${quoted(want)}${far ? `. The closest is ${far}` : ''}, so it can be worth the trip.${similar ? ' After those, similar ones.' : ''}${price}`;
  const how = whom === 'whoever is furthest' ? 'The fairest trip for all of you comes first.' : whom ? `The best match closest to ${whom} comes first.` : 'Tick “Near me” and I’ll put the closest first.'; // prettier-ignore
  return `I know ${total} places for ${quoted(want)}. ${how}${nearest != null && nearest > 4000 && far ? ` The closest is ${far}.` : ''}${price}${close}`;
}

type Said = Parameters<typeof replyTo>[0];
/** The same in one short line (founder, 2027-01-01): how many, or plainly that it is not there. */
export function lineTo(p: Said): string {
  const { ask, total, shown, none } = p;
  const want = quoted(properWords(ask.want));
  if (!ask.want)
    return shown ? `${total.toLocaleString('en-SG')} places` : 'Nothing with all of these on';
  if (!shown) return `I don’t know a place for ${want} yet`;
  if (none) return `I don’t have ${want} itself. These are the closest to it`;
  if (p.might) return `${total} likely places for ${want}. Ring before you go`;
  if (p.stretched === 'how')
    return `None for ${want} with all of these on, so here are the closest`;
  if (p.stretched === 'time')
    return `None for ${want} in the time you have, so here are the closest`;
  return `${total.toLocaleString('en-SG')} ${total === 1 ? 'place' : 'places'} for ${want}`;
}
/** What nobody recorded, said once under the list and not left for them to find out at the door. */
export function notesTo(p: Said): string {
  const { ask } = p;
  const then =
    ask.open === 'now' ? 'open now' : ask.open === 'allday' ? 'open 24 hours' : 'open then';
  return [
    ask.open == null
      ? 'I only know the opening hours shown on a card, so check before you go.'
      : p.sureOpen
        ? `${p.sureOpen} ${p.sureOpen === 1 ? 'is' : 'are'} ${then} by the hours I have, first in the list. I don’t know the hours of the rest.`
        : `I don’t know which of these are ${then}, so check before you go.`,
    ask.open === 'now' && PUBLIC_HOLIDAYS[p.today ?? ''] ? 'It’s a public holiday, and most places don’t say if that changes their hours.' : '',
    /\bhalal\b/i.test(ask.want) ? 'Halal certificates run out, so check the one on the wall.' : '',
    !p.priced ? 'I don’t have prices for these.' : ask.cheap ? 'These usually cost less, but I don’t have exact prices.' : '',
  ].filter(Boolean).join(' '); // prettier-ignore
}
