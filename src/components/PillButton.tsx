import type { LucideIcon } from '@/components/icons';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { layout, palette, radius } from '@/theme';

import { redGlow } from './glass';
import { PressableScale } from './primitives/PressableScale';
import { isDarkSurface, surfaceColors, useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';

export type PillVariant = 'ink' | 'signal' | 'paper' | 'ghost';
export type PillSize = 'sm' | 'md' | 'lg';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: PillVariant;
  size?: PillSize;
  iconLeft?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  /** Defaults to the label. Use when the label alone is ambiguous ("Yes" next to a name). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** External link. On web the pill becomes a real <a target="_blank">, which pop-up blockers
   * and in-app browsers allow; on native it opens with onPress. */
  href?: string;
  /** One choice of several (a radio): sets the selected state for screen readers, web included. */
  selected?: boolean;
};

const heights: Record<PillSize, number> = { sm: 36, md: 48, lg: 56 };
const padX: Record<PillSize, number> = { sm: 14, md: 20, lg: 24 };
const iconSize: Record<PillSize, number> = { sm: 16, md: 18, lg: 20 };

/**
 * Pill buttons, like "Track / Monitor / Verify" in the reference.
 *   ink    - soft pink, deep red label: the default action (black until ADR-099)
 *   signal - red, white label: the ONE most important action on a screen
 *   paper  - off-white, ink label: primary action on dark cards
 *   ghost  - transparent with hairline border, adapts to the surface
 * Small pills are 36pt tall but get hitSlop to reach the 44pt minimum touch target.
 */
export function PillButton({
  label,
  onPress,
  variant = 'ink',
  size = 'md',
  iconLeft: IconLeft,
  iconRight: IconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityHint,
  accessibilityLabel,
  style,
  testID,
  href,
  selected,
}: Props) {
  const onSurface = useSurface();
  const surface = surfaceColors[onSurface];
  // A black pill vanishes on a dark card or the dark canvas: there it becomes the paper pill.
  const kind: PillVariant =
    variant === 'ink' && (onSurface === 'dark' || onSurface === 'canvasDark') ? 'paper' : variant;
  const bg =
    kind === 'ink'
      ? palette.blushDeep
      : kind === 'signal'
        ? palette.signal
        : kind === 'paper'
          ? palette.paper
          : 'transparent';
  const fg =
    kind === 'ink'
      ? palette.signalDeep
      : kind === 'paper'
        ? palette.ink
        : kind === 'ghost'
          ? surface.primary
          : palette.white;
  const height = heights[size];
  const slop = Math.max(0, (layout.minTouch - height) / 2);
  const inactive = disabled || loading;

  return (
    <PressableScale
      onPress={href && Platform.OS === 'web' ? undefined : onPress}
      {...(href && Platform.OS === 'web'
        ? { href, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
        : null)}
      disabled={inactive}
      hitSlop={slop}
      accessibilityRole={href ? 'link' : selected !== undefined ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading, checked: selected }}
      {...(selected !== undefined ? { 'aria-checked': selected } : null)}
      aria-disabled={inactive}
      aria-busy={loading}
      testID={testID}
      style={[
        styles.pill,
        {
          height,
          paddingHorizontal: padX[size],
          backgroundColor: bg,
          opacity: disabled ? 0.4 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        kind === 'signal' && !disabled && redGlow,
        kind === 'ghost' && {
          borderWidth: 1,
          borderColor: isDarkSurface(onSurface) ? 'rgba(255,255,255,0.34)' : 'rgba(158,10,30,0.42)',
        },
        style,
      ]}
    >
      {/* The label stays laid out (invisible) while loading so the pill keeps its width. */}
      <View style={[styles.row, loading && styles.hidden]}>
        {IconLeft ? <IconLeft color={fg} size={iconSize[size]} strokeWidth={1.75} /> : null}
        <Text
          variant="bodyStrong"
          style={[{ color: fg }, size === 'sm' && styles.smLabel]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {IconRight ? <IconRight color={fg} size={iconSize[size]} strokeWidth={1.75} /> : null}
      </View>
      {loading ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator color={fg} />
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smLabel: { fontSize: 13, lineHeight: 18 },
  hidden: { opacity: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
