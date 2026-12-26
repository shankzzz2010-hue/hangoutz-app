import { Fragment } from 'react';

import type { TypeVariant } from '@/theme';

import { Text, type TextProps } from './primitives/Text';

/** Glyphs available inside headlines. Tokens are written as {arrow}, {loop}, etc. */
export const GLYPHS = {
  arrow: '→',
  loop: '↻',
  plus: '+',
  dot: '•',
  star: '✱',
} as const;
export type GlyphName = keyof typeof GLYPHS;

type Segment = { kind: 'text'; value: string } | { kind: 'glyph'; name: GlyphName };

export function parseGlyphs(template: string): Segment[] {
  const out: Segment[] = [];
  const re = /\{(\w+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template))) {
    const name = m[1] as string;
    if (!(name in GLYPHS)) continue;
    if (m.index > last) out.push({ kind: 'text', value: template.slice(last, m.index) });
    out.push({ kind: 'glyph', name: name as GlyphName });
    last = m.index + m[0].length;
  }
  if (last < template.length) out.push({ kind: 'text', value: template.slice(last) });
  return out;
}

/** What a screen reader says: the words, without arrows. */
export function spokenText(template: string): string {
  return parseGlyphs(template)
    .map((s) => (s.kind === 'text' ? s.value : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

type Props = Omit<TextProps, 'children' | 'variant'> & {
  /** e.g. "Find the spot {arrow} and go again {loop}" */
  text: string;
  variant?: Extract<TypeVariant, 'display' | 'h1' | 'h2'>;
};

/**
 * Heavy headline with red glyphs in the text flow, like "Moving critical Materials -> and
 * Back (loop) Again". Glyphs are large text, so raw signal red passes contrast (>=3:1).
 */
export function InlineGlyphHeadline({ text, variant = 'h1', ...rest }: Props) {
  return (
    <Text
      variant={variant}
      accessibilityRole="header"
      accessibilityLabel={spokenText(text)}
      {...rest}
    >
      {parseGlyphs(text).map((s, i) =>
        s.kind === 'text' ? (
          <Fragment key={i}>{s.value}</Fragment>
        ) : (
          // Part of the headline, not a heading of its own.
          <Text key={i} variant={variant} tone="signal" role="none">
            {GLYPHS[s.name]}
          </Text>
        ),
      )}
    </Text>
  );
}
