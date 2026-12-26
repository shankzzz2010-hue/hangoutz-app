import { ORGANISATION_KIND_LABELS } from '@kaki/shared';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  BadgeCheck,
  Card,
  EmptyState,
  LoadingCards,
  PillButton,
  Plus,
  PressableScale,
  QueryView,
  Screen,
  ScreenHeader,
  Text,
} from '@/components';
import type { MyOrganisation } from '@/lib/backend';
import { useMyOrganisations } from '@/lib/queries';
import { palette, space } from '@/theme';

const STATUS: Record<MyOrganisation['status'], string> = {
  pending: 'Waiting for review',
  published: 'Published',
  rejected: 'Not approved',
};

/**
 * Organisations you belong to (spec 2.5, 5.5). Registering one makes you its owner; listings you
 * post for it still go through review, and "Verified organiser" only appears once our team has
 * confirmed you really run it.
 */
export default function MyOrganisations() {
  const orgs = useMyOrganisations();
  return (
    <Screen>
      <ScreenHeader title="Organisations" fallback="/profile" />
      <View style={styles.stack}>
        <Text tone="secondary">
          Run a club, charity, school group or community group? Register it to post listings under
          its name. Our team checks every organisation, and verifies the ones we can confirm.
        </Text>
        <PillButton
          label="Register an organisation"
          iconLeft={Plus}
          variant="signal"
          onPress={() => router.push('/organisation/new')}
          style={styles.start}
        />
        <QueryView query={orgs} loading={<LoadingCards count={2} height={88} />}>
          {(list) =>
            list.length ? (
              <View style={styles.gap}>
                {list.map((o) => (
                  <PressableScale
                    key={o.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${o.name}, ${STATUS[o.status]}`}
                    onPress={() =>
                      router.push({ pathname: '/organisation/[id]', params: { id: o.id } })
                    }
                  >
                    <Card variant="paper" contentStyle={styles.gapSm}>
                      <View style={styles.row}>
                        <Text variant="bodyStrong" style={styles.flex}>
                          {o.name}
                        </Text>
                        {o.verified ? (
                          <BadgeCheck
                            size={18}
                            color={palette.success}
                            accessibilityLabel="Verified"
                          />
                        ) : null}
                      </View>
                      <Text variant="caption" tone="secondary">
                        {[
                          ORGANISATION_KIND_LABELS[o.kind],
                          o.role === 'owner' ? 'You own it' : 'You can post for it',
                          o.verified ? 'Verified' : STATUS[o.status],
                        ].join(' · ')}
                      </Text>
                    </Card>
                  </PressableScale>
                ))}
              </View>
            ) : (
              <EmptyState
                headline="No organisations {arrow} yet"
                body="Register one to post its events, volunteering and projects under its name."
              />
            )
          }
        </QueryView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  gap: { gap: space.sm },
  gapSm: { gap: space.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
