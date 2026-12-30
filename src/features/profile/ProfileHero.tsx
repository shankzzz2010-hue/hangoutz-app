import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { Avatar, Pencil, PressableScale, Text } from '@/components';
import { surfaceStyle } from '@/components/glass';
import { palette, radius, space, useTheme } from '@/theme';

const SIZE = 124;
const OUTER = SIZE + 16;

export type HeroStat = { value: number; label: string; onPress?: () => void };

/**
 * The top of a profile, yours or a friend's: a big picture in a ring that runs red, violet, gold,
 * with a glow behind it, then the name, then three real numbers.
 */
export function ProfileHero(props: {
  id: string;
  name: string;
  username: string;
  url: string | null;
  onPicture?: () => void;
  stats: readonly HeroStat[];
  /** What they like, in words. */
  likes?: readonly string[];
  children?: React.ReactNode;
}) {
  const { dark, colors } = useTheme();
  const picture = (
    <View style={styles.picture}>
      <Svg width={OUTER} height={OUTER} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="hero-ring" x1="0" y1="1" x2="1" y2="0">
            <Stop offset={0} stopColor={palette.signal} />
            <Stop offset={0.62} stopColor={palette.violet} />
            <Stop offset={1} stopColor={palette.goldOnDark} />
          </LinearGradient>
        </Defs>
        <Circle
          cx={OUTER / 2}
          cy={OUTER / 2}
          r={OUTER / 2 - 2}
          fill="none"
          stroke="url(#hero-ring)"
          strokeWidth={3}
        />{' '}
        {/* prettier-ignore */}
      </Svg>
      <Avatar
        name={props.name}
        url={props.url}
        seed={props.id}
        size={SIZE}
        ringColor={colors.background}
      />{' '}
      {/* prettier-ignore */}
      {props.onPicture ? (
        <View style={[styles.edit, { borderColor: colors.background }]}>
          <Pencil size={15} color={palette.white} />
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={styles.wrap}>
      <View
        style={[styles.halo, { boxShadow: `0 0 70px 26px rgba(220,10,43,${dark ? 0.3 : 0.14})` }]}
      >
        {props.onPicture ? (
          <PressableScale
            onPress={props.onPicture}
            accessibilityRole="button"
            accessibilityLabel="Change your picture"
          >
            {picture}
          </PressableScale>
        ) : (
          picture
        )}
      </View>
      <View style={styles.names}>
        <Text variant="h1" role="heading" aria-level={1} numberOfLines={2} style={styles.middle}>
          {props.name}
        </Text>
        <Text tone="secondary">@{props.username}</Text>
      </View>
      {props.children}
      {props.stats.length ? (
        <View style={[surfaceStyle(dark), styles.stats]}>
          {props.stats.map((s, i) => (
            <View
              key={s.label}
              style={[styles.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.line }]}
            >
              <PressableScale
                onPress={s.onPress}
                disabled={!s.onPress}
                accessibilityRole={s.onPress ? 'button' : undefined}
                accessibilityLabel={`${s.value} ${s.label}`}
                style={styles.statIn}
              >
                <Text variant="h2">{String(s.value)}</Text>
                <Text variant="caption" tone="secondary">
                  {s.label}
                </Text>
              </PressableScale>
            </View>
          ))}
        </View>
      ) : null}
      {props.likes?.length ? (
        <View style={styles.likes}>
          {props.likes.slice(0, 6).map((w) => (
            <View
              key={w}
              style={[styles.like, { borderColor: colors.line, backgroundColor: colors.raised }]}
            >
              <Text variant="caption">{w}</Text>
            </View>
          ))}
          {props.likes.length > 6 ? (
            <View style={[styles.like, styles.more]}>
              <Text variant="caption" tone="secondary">{`and ${props.likes.length - 6} more`}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingTop: space.lg },
  halo: { borderRadius: OUTER / 2 },
  picture: { width: OUTER, height: OUTER, alignItems: 'center', justifyContent: 'center' },
  edit: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.signal,
  },
  names: { alignItems: 'center', gap: 2 },
  middle: { textAlign: 'center' },
  stats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    maxWidth: 520,
    width: '100%',
    marginHorizontal: 'auto',
    borderRadius: radius.card,
    paddingVertical: space.sm,
  },
  stat: { flex: 1 },
  statIn: { alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
  likes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs },
  like: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  more: { borderColor: 'transparent' },
});
