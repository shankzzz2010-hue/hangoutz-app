import { MIN_INTERESTS } from '@kaki/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  ArrowRight,
  errorMessage,
  PageContainer,
  PillButton,
  Screen,
  ScreenHeader,
  Text,
  useToast,
} from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { onboardingFlag } from '@/features/auth/onboardingFlag';
import { InterestTiles } from '@/features/interests/InterestTiles';
import { useInterestCatalogue, useUpdateProfile } from '@/lib/queries';
import { space, useTheme } from '@/theme';

/** Welcome, step 2 of 2 (v4 release 3). `?edit=1` is the same page opened from Profile. */
export default function PickInterests() {
  const edit = useLocalSearchParams<{ edit?: string }>().edit === '1';
  const { profile } = useAuth();
  const { colors } = useTheme();
  const toast = useToast();
  const update = useUpdateProfile();
  const list = useInterestCatalogue();
  const [picks, setPicks] = useState<{ keys: string[]; own: string[] } | null>(null);
  const [note, setNote] = useState('');
  if (!profile) return null;

  const keys = picks?.keys ?? profile.interests;
  const own = picks?.own ?? profile.customInterests;
  const n = keys.length + own.length;
  const enough = n >= MIN_INTERESTS;

  function save() {
    update.mutate(
      { interests: keys, customInterests: own },
      {
        onSuccess: () => {
          void onboardingFlag.clear();
          if (edit && router.canGoBack()) router.back();
          else router.replace('/ideas');
        },
        onError: (e) => toast(errorMessage(e)),
      },
    );
  }

  return (
    <Screen scroll={false} bleed edges={['top', 'bottom']}>
      <PageContainer style={styles.head}>
        {edit ? (
          <ScreenHeader title="What do you like doing?" fallback="/profile" />
        ) : (
          <>
            <Text variant="overline" tone="secondary">
              Step 2 of 2
            </Text>
            <Text variant="h1" accessibilityRole="header">
              What do you like doing?
            </Text>
          </>
        )}
      </PageContainer>
      {/* The list is read once first, so a tile never swaps under someone's finger. */}
      {list.isPending ? (
        <ActivityIndicator style={styles.wait} accessibilityLabel="Loading" />
      ) : (
        <InterestTiles
          selected={keys}
          custom={own}
          band={profile.ageBand}
          onChange={(k, o) => setPicks({ keys: k, own: o })}
          onNote={setNote}
        />
      )}
      <View
        style={[styles.bar, { backgroundColor: colors.background, borderTopColor: colors.line }]}
      >
        <PageContainer style={styles.barIn}>
          <View style={styles.under}>
            <Text
              variant="caption"
              tone="secondary"
              numberOfLines={1}
              accessibilityLiveRegion="polite"
              style={styles.note}
            >
              {note || 'You can change these any time.'}
            </Text>
            <Text
              variant="caption"
              tone="secondary"
              accessibilityRole="link"
              onPress={() => router.push('/legal/credits')}
              style={styles.credits}
            >
              Photo credits
            </Text>
          </View>
          <PillButton
            label={!enough ? 'Pick 1 or more' : edit ? `Save (${n})` : `Continue (${n})`}
            iconRight={enough ? ArrowRight : undefined}
            onPress={save}
            disabled={!enough}
            loading={update.isPending}
            fullWidth
            size="lg"
          />
        </PageContainer>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: space.md, paddingBottom: space.sm, gap: 2 },
  wait: { flex: 1 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  under: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flex: 1 },
  credits: { textDecorationLine: 'underline', paddingVertical: 4 },
  barIn: { paddingVertical: space.sm, gap: space.xs },
});
