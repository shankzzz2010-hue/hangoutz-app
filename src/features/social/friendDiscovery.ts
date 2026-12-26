import { EXPLORE_TOPICS, placeTopic } from '@kaki/shared';

import type { Place } from '@/lib/backend';

export type FriendDiscovery = {
  /** Places you and this friend both hearted. */
  both: Place[];
  /** Places they hearted that you have not. */
  theirs: Place[];
  /** Topics (Explore's "What are you into?") that both of you have hearts in. */
  topics: { key: string; label: string }[];
  /** Places in those topics that neither of you has hearted yet. */
  similar: Place[];
};

/**
 * What one friend's hearts mean for you (overhaul brief, Home). Built only from real hearts the
 * friend shares with you; nothing is inferred about people who keep theirs private.
 */
export function friendDiscovery(
  places: readonly Place[],
  mine: ReadonlySet<string>,
  friendIds: readonly string[],
  similarMax = 10,
): FriendDiscovery {
  const byId = new Map(places.map((p) => [p.id, p]));
  const theirSet = new Set(friendIds);
  const both: Place[] = [];
  const theirs: Place[] = [];
  for (const id of friendIds) {
    const p = byId.get(id);
    if (!p) continue;
    (mine.has(id) ? both : theirs).push(p);
  }
  const topicOf = (id: string) => placeTopic(byId.get(id)?.kind);
  const myTopics = new Set([...mine].map(topicOf).filter(Boolean));
  const shared = new Set([...theirSet].map(topicOf).filter((t) => t && myTopics.has(t)));
  const topics = EXPLORE_TOPICS.filter((t) => shared.has(t.key)).map((t) => ({
    key: t.key,
    label: t.label,
  }));
  const similar = places
    .filter((p) => !mine.has(p.id) && !theirSet.has(p.id) && shared.has(placeTopic(p.kind)))
    // Places with a photo first, then by name, so the list is stable between renders.
    .sort((a, b) => Number(!!b.photoUrl) - Number(!!a.photoUrl) || a.name.localeCompare(b.name))
    .slice(0, similarMax);
  return { both, theirs, topics, similar };
}
