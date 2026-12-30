import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { glow as glowStyle, palette, radius, space, useTheme } from '@/theme';

import { lift, redGlow, surfaceStyle } from './glass';
import { EasedGradient } from './EasedGradient';
import { PressableScale } from './primitives/PressableScale';
import { SurfaceContext, type Surface } from './primitives/Surface';

export type CardVariant = 'paper' | 'ink' | 'signal' | 'photo';

type Props = {
  variant?: CardVariant;
  children?: ReactNode;
  /** Photo variant: the image. Without one, a dark placeholder renders instead. */
  source?: ImageSource | string | number | null;
  /** Photo variant: the image could not be loaded. */
  onImageError?: () => void;
  /** Photo variant: red rim light from one edge at 25% (section 5.4). */
  rimLight?: 'left' | 'right' | 'top' | false;
  /** Photo variant: darken the bottom for legible text. Default true. */
  scrim?: boolean;
  /** Red glow shadow: only for live/active cards on dark. */
  glow?: boolean;
  padding?: number;
  minHeight?: DimensionValue;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

const surfaceFor: Record<CardVariant, Surface> = {
  paper: 'light',
  ink: 'dark',
  signal: 'signal',
  photo: 'dark',
};

const backgroundFor: Record<CardVariant, string> = {
  paper: palette.paper,
  ink: palette.ink2,
  signal: palette.signal,
  photo: palette.ink2,
};

const rimGradient = {
  left: { start: { x: 0, y: 0.5 }, end: { x: 0.6, y: 0.5 } },
  right: { start: { x: 1, y: 0.5 }, end: { x: 0.4, y: 0.5 } },
  top: { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 0.6 } },
} as const;

/** Radius-20 card in four variants. Sets the Surface so text inside picks the right colours. */
export function Card({
  variant = 'paper',
  children,
  source,
  onImageError,
  rimLight = false,
  scrim = true,
  glow = false,
  padding = space.lg,
  minHeight,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  contentStyle,
  testID,
}: Props) {
  const theme = useTheme();
  // In dark mode the light card becomes a raised dark card with a hairline edge, so the whole
  // screen follows the theme instead of showing off-white panels on a black page.
  // And in light mode there are no black cards: 'ink' is the same pale card, with ink on it (ADR-099).
  const surface: Surface =
    variant === 'paper' || variant === 'ink'
      ? theme.dark
        ? 'dark'
        : 'light'
      : surfaceFor[variant];
  const isPhoto = variant === 'photo';
  const body = (
    <>
      {isPhoto ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {source ? (
            <Image
              source={source}
              onError={onImageError}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={200}
              accessible={false}
              accessibilityLabel=""
              accessibilityIgnoresInvertColors
            />
          ) : (
            <LinearGradient
              colors={theme.dark ? [palette.ink3, palette.ink] : [palette.signalText, '#5E0616']}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          {rimLight ? (
            <EasedGradient
              from="rgba(220,10,43,0.25)"
              to="rgba(220,10,43,0)"
              direction={rimGradient[rimLight]}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          {scrim ? (
            <EasedGradient
              from={source ? 'rgba(12,10,9,0.18)' : 'rgba(12,10,9,0)'}
              to={source ? 'rgba(12,10,9,0.88)' : palette.scrim}
              startAt={source ? 0 : 0.35}
              endAt={source ? 0.9 : 1}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
      ) : null}
      <View style={[{ padding, flexGrow: 1 }, isPhoto && styles.photoContent, contentStyle]}>
        {children}
      </View>
    </>
  );

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    { backgroundColor: backgroundFor[variant], minHeight },
    isPhoto && !theme.dark && { backgroundColor: '#5E0616' },
    // The off-white card became the page's own surface: light from above and a fine edge.
    variant === 'paper' && surfaceStyle(theme.dark),
    variant === 'ink' && surfaceStyle(theme.dark),
    variant === 'signal' && redGlow,
    isPhoto && styles.photoEdge,
    glow && glowStyle,
    style,
  ];

  return (
    <SurfaceContext.Provider value={surface}>
      {onPress ? (
        <PressableScale
          {...lift}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          style={cardStyle}
          testID={testID}
        >
          {body}
        </PressableScale>
      ) : (
        <View
          style={cardStyle}
          accessibilityLabel={accessibilityLabel}
          accessible={!!accessibilityLabel}
          testID={testID}
        >
          {body}
        </View>
      )}
    </SurfaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  photoEdge: { borderWidth: 1, borderColor: palette.lineDark },
  card: { borderRadius: radius.card, overflow: 'hidden' },
  photoContent: { justifyContent: 'flex-end' },
});
