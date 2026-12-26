import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Check, PillButton, Text, UserPlus, useToast, X } from '@/components';
import { errorMessage } from '@/components/QueryState';
import { PersonRow } from '@/features/friends/PersonRow';
import type { Nomination, NominationStatus, PlanDetail } from '@/lib/backend';
import { useFriends, usePlanActions } from '@/lib/queries';
import { space } from '@/theme';

const RESULT: Record<NominationStatus, (name: string) => string> = {
  added: (n) => `${n} is in`,
  open: (n) => `Asked the others about ${n}`,
  rejected: (n) => `${n} isn’t joining this one`,
};

/**
 * Who is in the plan, and who joins next. In 'creator' mode the organiser adds friends
 * directly; in 'vote' mode anyone in the plan suggests a friend and a majority decides.
 */
export function WhosIn({ plan }: { plan: PlanDetail }) {
  const toast = useToast();
  const actions = usePlanActions();
  const friends = useFriends();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const voting = plan.status === 'voting';
  const voteMode = plan.guestListMode === 'vote';
  const canSuggest = voting && (voteMode || plan.isCreator);
  const open = plan.nominations.filter((n) => n.status === 'open');
  const decided = plan.nominations.filter((n) => n.status === 'rejected');
  const taken = new Set([...plan.members.map((m) => m.id), ...open.map((n) => n.nominee.id)]);
  const candidates = (friends.data?.friends ?? []).filter((f) => !taken.has(f.id));

  async function run(key: string, fn: () => Promise<NominationStatus>, name: string) {
    setBusy(key);
    try {
      toast(RESULT[await fn()](name));
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        {`Who’s invited (${plan.members.length})`}
      </Text>
      <Text variant="caption" tone="secondary">
        {voteMode
          ? 'Anyone here can suggest a friend. They join once more than half of you are happy.'
          : `${plan.isCreator ? 'You pick' : `${plan.creatorName} picks`} who joins. Anyone with the link can still say what they think.`}
      </Text>
      <Text>{plan.members.map((m) => m.displayName).join(', ')}</Text>

      {open.map((n) => (
        <NominationRow
          key={n.nominee.id}
          n={n}
          busy={busy === n.nominee.id}
          disabled={!voting}
          onVote={(approve) =>
            void run(
              n.nominee.id,
              () => actions.voteNomination(plan.id, n.nominee.id, approve),
              n.nominee.displayName,
            )
          }
        />
      ))}
      {decided.length ? (
        <Text variant="caption" tone="secondary">
          {`Not added: ${decided.map((n) => n.nominee.displayName).join(', ')}`}
        </Text>
      ) : null}

      {canSuggest ? (
        picking ? (
          <View style={styles.gapSm}>
            <Text variant="overline" tone="secondary">
              {voteMode ? 'Suggest a friend' : 'Add a friend'}
            </Text>
            {candidates.length ? (
              candidates.map((f) => (
                <PersonRow key={f.id} person={f}>
                  <PillButton
                    label={voteMode ? 'Suggest' : 'Add'}
                    size="sm"
                    variant="ink"
                    loading={busy === f.id}
                    onPress={() =>
                      void run(f.id, () => actions.nominate(plan.id, f.id), f.displayName).then(
                        () => setPicking(false),
                      )
                    }
                  />
                </PersonRow>
              ))
            ) : (
              <Text variant="caption" tone="secondary">
                All your friends are already in or suggested.
              </Text>
            )}
            <PillButton
              label="Done"
              size="sm"
              variant="ghost"
              onPress={() => setPicking(false)}
              style={styles.start}
            />
          </View>
        ) : (
          <PillButton
            label={voteMode ? 'Suggest someone' : 'Add someone'}
            size="sm"
            variant="ink"
            iconLeft={UserPlus}
            onPress={() => setPicking(true)}
            style={styles.start}
          />
        )
      ) : null}
    </Card>
  );
}

function NominationRow({
  n,
  busy,
  disabled,
  onVote,
}: {
  n: Nomination;
  busy: boolean;
  disabled: boolean;
  onVote: (approve: boolean) => void;
}) {
  const caption = `Suggested by ${n.nominatedByName} · ${n.yes} happy, ${n.needed} needed`;
  return (
    <View style={styles.nomination}>
      <PersonRow person={n.nominee} caption={caption} />
      <View style={styles.row}>
        <PillButton
          label="Yes, add"
          size="sm"
          variant={n.myVote === true ? 'signal' : 'ghost'}
          iconLeft={Check}
          loading={busy}
          disabled={disabled}
          accessibilityLabel={`Yes, add ${n.nominee.displayName}`}
          onPress={() => onVote(true)}
        />
        <PillButton
          label="No"
          size="sm"
          variant={n.myVote === false ? 'ink' : 'ghost'}
          iconLeft={X}
          disabled={disabled}
          accessibilityLabel={`No, do not add ${n.nominee.displayName}`}
          onPress={() => onVote(false)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  gapSm: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs, paddingLeft: 52 },
  nomination: { gap: space.xxs },
  start: { alignSelf: 'flex-start' },
});
