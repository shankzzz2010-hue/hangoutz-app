import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { palette, typography, type TypeVariant } from '@/theme';

import { surfaceColors, useSurface } from './Surface';

/**
 * Semantic tones adapt to the surface the text sits on (preferred):
 *   primary | secondary | accent
 * Explicit tones are escape hatches; check src/theme/contrast.test.ts before using one.
 */
export type TextTone =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'ink'
  | 'white'
  | 'muted'
  | 'mutedInk'
  | 'signal' // large text (>=18pt bold) and glyphs only
  | 'signalText'
  | 'signalOnDark';

export type TextProps = RNTextProps & {
  variant?: TypeVariant;
  tone?: TextTone;
  align?: TextStyle['textAlign'];
};

const HEADING_LEVEL: Partial<Record<TypeVariant, number>> = { display: 1, h1: 1, h2: 2 };

/** The only way text should be rendered: enforces the type scale and accessible colours. */
export function Text({ variant = 'body', tone = 'primary', align, style, ...rest }: TextProps) {
  const surface = surfaceColors[useSurface()];
  const { maxFontSizeMultiplier, ...variantStyle } = typography[variant];
  const color =
    tone === 'primary' || tone === 'secondary' || tone === 'accent' ? surface[tone] : palette[tone];
  // Screen titles and section titles are headings for screen readers (h1 / h2 on web). A smaller
  // variant marked as a header is a section title: without a level, web would make it an h1.
  const isHeader = rest.role === 'heading' || rest.accessibilityRole === 'header';
  const level = HEADING_LEVEL[variant] ?? (isHeader ? 2 : undefined);
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      {...(level && (isHeader || (rest.role === undefined && rest.accessibilityRole === undefined))
        ? { role: 'heading' as const, 'aria-level': level }
        : null)}
      {...rest}
      style={[variantStyle, { color }, align ? { textAlign: align } : null, style]}
    />
  );
}
