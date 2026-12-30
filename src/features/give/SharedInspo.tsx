import { publicFacts, publicTitle, type SharedPlan } from '@kaki/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  Card,
  errorMessage,
  PillButton,
  PlaceImage,
  PressableScale,
  ResponsiveGrid,
  Text,
  useToast,
} from '@/components';
import type { MyPublicPlan } from '@/lib/backend';
import { confirm } from '@/lib/confirm';
import { useMyPublicPlans, usePublicPlanActions, usePublicPlans } from '@/lib/queries';
import { useNow } from '@/lib/useNow';
import { palette, radius, space, useTheme } from '@/theme';

import { useKnownStops } from './SharedPlanView';

export const usedLine = (n: number) =>
  n ? `${n} ${n === 1 ? 'person' : 'people'} used your plan. Thank you.` : null;

/** The top of Plan inspo: what other people shared, and a private word about your own. */
export function SharedInspo() {
  const feed = usePublicPlans();
  const mine = useMyPublicPlans();
  return (
    <View style={styles.stack}>
      {mine.data?.length ? <Mine list={mine.data} /> : null}
      <Text variant="h2" accessibilityRole="header">
        Shared by people
      </Text>
      {feed.data?.length ? (
        <ResponsiveGrid>
          {feed.data.map((p) => (
            <Tile key={p.id} plan={p} />
          ))}
        </ResponsiveGrid>
      ) : feed.isPending ? null : (
        <Text tone="secondary">
          {feed.error
            ? 'Shared plans could not load just now.'
            : 'None yet. Had a good day out? Open that plan and give it to someone else.'}
        </Text>
      )}
    </View>
  );
}

function Tile({ plan }: { plan: SharedPlan }) {
  const { colors } = useTheme();
  const known = useKnownStops(plan.stops);
  const cover = known.find((k) => k.place?.photoUrl)?.place;
  const title = publicTitle(plan, known.map((k) => k.name)); // prettier-ignore
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/inspo/[id]', params: { id: plan.id } })}
      accessibilityRole="link"
      style={[styles.tile, { backgroundColor: colors.raised, borderColor: colors.line }]}
    >
      {cover ? (
        <PlaceImage place={cover} style={styles.cover} />
      ) : (
        <View style={[styles.cover, styles.blank]} />
      )}
      <View style={styles.body}>
        <Text variant="h3" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="caption" tone="secondary">
          {publicFacts(plan)}
        </Text>
        <Text variant="caption" tone="secondary">
          Shared by someone on Hangoutz
        </Text>
      </View>
    </PressableScale>
  );
}

function Mine({ list }: { list: readonly MyPublicPlan[] }) {
  return (
    <Card variant="paper" contentStyle={styles.gap}>
      <Text variant="h3" accessibilityRole="header">
        Plans you shared
      </Text>
      <Text variant="caption" tone="secondary">
        Only you see this.
      </Text>
      {list.map((m) => (
        <MineRow key={m.id} mine={m} />
      ))}
    </Card>
  );
}

function MineRow({ mine }: { mine: MyPublicPlan }) {
  const toast = useToast();
  const now = useNow();
  const actions = usePublicPlanActions();
  const known = useKnownStops(mine.plan.stops);
  const title = publicTitle(mine.plan, known.map((k) => k.name)); // prettier-ignore
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" tone="secondary">
          {usedLine(mine.used) ?? stateLine(mine, now)}
        </Text>
      </View>
      {mine.status === 'removed' ? null : (
        <PillButton
          label="Take down"
          accessibilityLabel={`Take down: ${title}`}
          size="sm"
          variant="ghost"
          onPress={() =>
            void confirm('Take this down?', 'Nobody will see it any more. Your own plan stays.', {
              confirmLabel: 'Take down',
              destructive: true,
            }).then((yes) =>
              yes
                ? actions.takeDown(mine.id).then(
                    () => toast('Taken down'),
                    (e: unknown) => toast(errorMessage(e)),
                  )
                : undefined,
            )
          }
        />
      )}
    </View>
  );
}

export function stateLine(m: Pick<MyPublicPlan, 'status' | 'liveFrom'>, now: number): string {
  if (m.status === 'removed') return 'Our team took this one down.';
  if (m.status === 'review') return 'We are reading it first. It goes up after that.';
  return Date.parse(m.liveFrom) > now
    ? 'It goes up once your day is over.'
    : 'It is up. Nobody has used it yet.';
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  tile: { borderWidth: 1, borderRadius: radius.card, overflow: 'hidden', flex: 1 },
  cover: { width: '100%', height: 140 },
  blank: { backgroundColor: palette.blushDeep },
  body: { padding: space.sm, gap: 4 },
});
