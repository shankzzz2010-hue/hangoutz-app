import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Copy,
  MessageCircle,
  PillButton,
  Send,
  Share2,
  Text,
  useToast,
  type PillSize,
  type PillVariant,
} from '@/components';
import { errorMessage } from '@/components/QueryState';
import { FEATURES } from '@/lib/features';
import { useChatActions, useChats, useFriends, useGroups, useSignedIn } from '@/lib/queries';
import {
  copyLink,
  openExternalUrl,
  shareLink,
  telegramShareUrl,
  whatsappShareUrl,
} from '@/lib/share';
import { space } from '@/theme';

export type ShareThing = {
  title: string;
  /** The line that goes with the link. */
  text: string;
  url: string;
  /** A plan goes into a chat as the whole plan, not as a link. */
  planId?: string;
  /** Who can open it, when that matters. */
  note?: string;
};
const FIRST = 5;

/**
 * The one way to share anything (v4 section 3.5): your chats, groups and friends first, then
 * WhatsApp, Telegram, the link, and the device's own menu, which is how a website reaches Instagram.
 */
export function ShareSheet({ thing, onClose }: { thing: ShareThing | null; onClose: () => void }) {
  return (
    <BottomSheet visible={!!thing} onClose={onClose} title="Share">
      {thing ? <Ways key={thing.url} thing={thing} /> : null}
    </BottomSheet>
  );
}

function Ways({ thing }: { thing: ShareThing }) {
  const { title, text, url, note, planId } = thing;
  const toast = useToast();
  const signedIn = useSignedIn();
  return (
    <View style={styles.stack}>
      <Text tone="secondary">{title}</Text>
      {signedIn ? <People message={`${text} ${url}`} planId={planId} /> : null}
      <View style={styles.row}>
        <PillButton
          label="WhatsApp"
          size="sm"
          variant="ghost"
          iconLeft={MessageCircle}
          onPress={() => openExternalUrl(whatsappShareUrl(text, url))}
        />
        <PillButton
          label="Telegram"
          size="sm"
          variant="ghost"
          iconLeft={Send}
          onPress={() => openExternalUrl(telegramShareUrl(text, url))}
        />
        <PillButton
          label="Copy link"
          size="sm"
          variant="ghost"
          iconLeft={Copy}
          onPress={() =>
            copyLink(url).then(
              () => toast('Link copied'),
              () => toast('Could not copy the link'),
            )
          }
        />
        <PillButton
          label="Instagram and more"
          size="sm"
          variant="ghost"
          iconLeft={Share2}
          onPress={() =>
            void shareLink(title, text, url).then((r) => r === 'copied' && toast('Link copied'))
          }
        />
      </View>
      {note ? (
        <Text variant="caption" tone="secondary">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

type To = {
  key: string;
  name: string;
  seed: string;
  url?: string | null;
  chat: () => Promise<string>;
};

/** Existing chats newest first, then groups and friends you have no chat with yet. */
function People({ message, planId }: { message: string; planId?: string }) {
  const toast = useToast();
  const chats = useChats();
  const groups = useGroups();
  const friends = useFriends();
  const actions = useChatActions();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<readonly string[]>([]);
  const mine = friends.data?.friends ?? [];
  const open = (chats.data ?? []).filter((c) =>
    c.kind === 'group'
      ? FEATURES.groupChats
      : FEATURES.directMessages && mine.some((f) => f.id === c.otherId),
  );
  const list: To[] = [
    ...open.map((c) => ({
      key: c.id,
      name: c.title,
      seed: c.otherId ?? c.id,
      url: mine.find((f) => f.id === c.otherId)?.avatarUrl ?? null,
      chat: () => Promise.resolve(c.id),
    })),
    ...(FEATURES.groupChats ? (groups.data ?? []) : [])
      .filter((g) => !open.some((c) => c.groupId === g.id))
      .map((g) => ({
        key: g.id,
        name: g.name,
        seed: g.id,
        url: null,
        chat: () => actions.openGroup(g.id),
      })),
    ...(FEATURES.directMessages ? mine : [])
      .filter((f) => !open.some((c) => c.otherId === f.id))
      .map((f) => ({
        key: f.id,
        name: f.displayName,
        seed: f.id,
        url: f.avatarUrl,
        chat: () => actions.openDm(f.id),
      })),
  ];
  if (!list.length) return null;

  async function send(to: To) {
    setBusy(to.key);
    try {
      const chat = await to.chat();
      await (planId ? actions.sendPlan(chat, planId) : actions.send(chat, message));
      setSent((s) => [...s, to.key]);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.people}>
      {(all ? list : list.slice(0, FIRST)).map((to) => {
        const done = sent.includes(to.key);
        return (
          <View key={to.key} style={styles.person}>
            <Avatar name={to.name} url={to.url} seed={to.seed} size={36} />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
              {to.name}
            </Text>
            <PillButton
              label={done ? 'Sent' : 'Send'}
              accessibilityLabel={done ? `Sent to ${to.name}` : `Send to ${to.name}`}
              size="sm"
              variant={done ? 'ghost' : 'ink'}
              disabled={done || busy !== null}
              loading={busy === to.key}
              onPress={() => void send(to)}
            />
          </View>
        );
      })}
      {!all && list.length > FIRST ? (
        <PillButton
          label={`Show all ${list.length}`}
          size="sm"
          variant="ghost"
          onPress={() => setAll(true)}
        />
      ) : null}
    </View>
  );
}

/** A button that opens the share sheet. */
export function ShareButton({
  label = 'Share',
  variant = 'ghost',
  size = 'md',
  ...thing
}: ShareThing & { label?: string; variant?: PillVariant; size?: PillSize }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PillButton
        label={label}
        variant={variant}
        size={size}
        iconLeft={Share2}
        onPress={() => setOpen(true)}
      />
      <ShareSheet thing={open ? thing : null} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md, paddingBottom: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  people: { gap: space.sm },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
