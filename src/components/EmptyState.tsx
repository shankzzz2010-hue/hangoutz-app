import type { LucideIcon } from '@/components/icons';
import { StyleSheet } from 'react-native';

import { space } from '@/theme';

import { Card } from './Card';
import { InlineGlyphHeadline } from './InlineGlyphHeadline';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';

type Props = {
  /** Supports glyph tokens: "Find the spot {arrow} and go again {loop}" */
  headline: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: LucideIcon;
  variant?: 'paper' | 'ink';
  /** 1 when this is the page's only title (not-found, an empty page without a header). */
  headingLevel?: 1 | 2;
};

/** Inline-glyph headline + one pill CTA. */
export function EmptyState({
  headline,
  body,
  actionLabel,
  onAction,
  actionIcon,
  variant = 'paper',
  headingLevel = 2,
}: Props) {
  return (
    <Card variant={variant} contentStyle={styles.content}>
      <InlineGlyphHeadline text={headline} variant="h1" aria-level={headingLevel} />
      {body ? (
        <Text variant="body" tone="secondary">
          {body}
        </Text>
      ) : null}
      {actionLabel ? (
        <PillButton
          label={actionLabel}
          onPress={onAction}
          variant={variant === 'ink' ? 'signal' : 'ink'}
          iconLeft={actionIcon}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ content: { gap: space.md, paddingVertical: space.xxl } });
