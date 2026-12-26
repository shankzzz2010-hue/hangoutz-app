import type { Conversation } from '@/lib/backend';

import { inboxOrder, unreadTotal } from './inbox';

const chat = (id: string, lastAt: string | null, unread = 0): Conversation => ({
  id,
  kind: 'dm',
  groupId: null,
  planId: null,
  title: id,
  otherId: null,
  otherUsername: null,
  lastBody: null,
  lastAt,
  lastSenderName: null,
  lastFromMe: false,
  unread,
});

it('puts unread first, then newest, then empty chats by name', () => {
  const list = [
    chat('old', '2026-12-01T00:00:00Z'),
    chat('zed', null),
    chat('new', '2026-12-10T00:00:00Z'),
    chat('unread-old', '2026-11-01T00:00:00Z', 2),
    chat('amy', null),
  ];
  expect(inboxOrder(list).map((c) => c.id)).toEqual(['unread-old', 'new', 'old', 'amy', 'zed']);
  expect(unreadTotal(list)).toBe(2);
});
