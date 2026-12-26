import type { Conversation } from '@/lib/backend';

/** Unread conversations first, then newest; chats with no messages yet last, by name. */
export function inboxOrder(chats: readonly Conversation[]): Conversation[] {
  return [...chats].sort((a, b) => {
    if (!!a.unread !== !!b.unread) return a.unread ? -1 : 1;
    if (a.lastAt && b.lastAt) return b.lastAt.localeCompare(a.lastAt);
    if (a.lastAt || b.lastAt) return a.lastAt ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
}

export function unreadTotal(chats: readonly Conversation[]): number {
  return chats.reduce((n, c) => n + c.unread, 0);
}
