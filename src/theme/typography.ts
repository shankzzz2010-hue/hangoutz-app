import type { TextStyle } from 'react-native';

/**
 * Font family names as registered by @expo-google-fonts. With custom fonts each weight is
 * its own family, so we never set `fontWeight` (doing so makes Android fall back to Roboto).
 */
export const fonts = {
  headBold: 'InterTight_700Bold',
  headSemi: 'InterTight_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export type TypeVariant =
  'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'caption' | 'overline' | 'data';

type VariantStyle = TextStyle & {
  /** Caps Dynamic Type growth so heavy headlines don't explode layouts. */
  maxFontSizeMultiplier: number;
};

/**
 * Five sizes: 32, 24, 18, 16, 13 (`display` is for the welcome screen alone). Nothing people read is
 * smaller than 13, and small text is never thin (ADR-077).
 */
/** Spec section 5.2. Sizes are size / line height; tracking is letterSpacing in points. */
export const typography: Record<TypeVariant, VariantStyle> = {
  display: {
    fontFamily: fonts.headBold,
    fontSize: 44,
    lineHeight: 46,
    letterSpacing: -1.5,
    maxFontSizeMultiplier: 1.25,
  },
  h1: {
    fontFamily: fonts.headBold,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1.0,
    maxFontSizeMultiplier: 1.3,
  },
  h2: {
    fontFamily: fonts.headBold,
    fontSize: 24,
    lineHeight: 27,
    letterSpacing: -0.6,
    maxFontSizeMultiplier: 1.4,
  },
  h3: {
    fontFamily: fonts.headSemi,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.3,
    maxFontSizeMultiplier: 1.6,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: 0,
    maxFontSizeMultiplier: 2,
  },
  bodyStrong: {
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    lineHeight: 23,
    letterSpacing: 0,
    maxFontSizeMultiplier: 2,
  },
  caption: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
    maxFontSizeMultiplier: 2,
  },
  overline: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    maxFontSizeMultiplier: 1.8,
  },
  data: {
    fontFamily: fonts.bodySemi,
    fontSize: 24,
    lineHeight: 27,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
    maxFontSizeMultiplier: 1.5,
  },
};
