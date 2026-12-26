import { aiPlanner } from '@kaki/shared';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Film, PressableScale, Text } from '@/components';
import { useDraft } from '@/features/planpage/draftStore';
import { backend } from '@/lib/backend';
import { useNow } from '@/lib/useNow';
import { openExternalUrl } from '@/lib/share';
import { radius, space } from '@/theme';

/** "In cinemas now" (ADR-073): tap a film to plan a day with it. Nothing shows when we cannot say. */
export function FilmsRow({ query = '' }: { query?: string }) {
  const date = aiPlanner.sgDateOf(new Date(useNow(3_600_000)));
  const ask = useDraft((s) => s.ask);
  const q = useQuery({
    queryKey: ['films', date],
    queryFn: () => backend.aiPlanner.films(date),
    staleTime: 3_600_000,
  });
  const words = query.trim().toLowerCase();
  const all = q.data?.films ?? [];
  const named = words ? all.filter((f) => f.title.toLowerCase().includes(words)) : all;
  const films = named.length || !/movie|film|cinema/.test(words) ? named : all;
  if (!films.length || !q.data) return null;
  return (
    <View style={styles.wrap}>
      <Text variant="h2" accessibilityRole="header">
        In cinemas now
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.row}>
        {films.map((f) => (
          <PressableScale
            key={f.title}
            accessibilityRole="button"
            accessibilityLabel={`Plan a day with ${f.title}`}
            onPress={() => {
              ask({ steps: [{ what: `Watch ${f.title}`, where: '' }, { what: 'Dinner', where: '' }] }); // prettier-ignore
              router.push('/plan/ai');
            }}
            style={styles.card}
          >
            <LinearGradient colors={['#C9141E', '#3A0508']} style={styles.fill}>
              <Film size={20} color="rgba(255,255,255,0.85)" />
              <View>
                <Text variant="bodyStrong" tone="white" numberOfLines={3}>
                  {f.title}
                </Text>
                <Text variant="caption" tone="white">
                  {f.minutes ? `${f.minutes} min` : 'Plan with it'}
                </Text>
              </View>
            </LinearGradient>
          </PressableScale>
        ))}
      </ScrollView>
      <Text
        variant="caption"
        tone="secondary"
        accessibilityRole="link"
        onPress={() => openExternalUrl(q.data!.sourceUrl)}
      >
        Listed on Showfind. Tap a film to plan a day with it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { gap: space.sm, paddingBottom: space.xs },
  card: { width: 150, height: 170, borderRadius: radius.card, overflow: 'hidden' },
  fill: { flex: 1, padding: space.sm, justifyContent: 'space-between' },
});
