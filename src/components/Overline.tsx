import { Text, type TextProps } from './primitives/Text';

type Props = Omit<TextProps, 'variant' | 'children'> & {
  /** Joined with " · ", e.g. ['Plan', 'Sat 14 Dec', '2:00 PM'] -> "PLAN · SAT 14 DEC · 2:00 PM". */
  parts: (string | null | undefined | false)[];
};

/** Uppercase metadata line, like "COLD CHAIN MONITOR · OCT 14 10:24 AM". */
export function Overline({ parts, tone = 'secondary', ...rest }: Props) {
  const text = parts.filter(Boolean).join(' · ');
  return (
    <Text variant="overline" tone={tone} {...rest}>
      {text}
    </Text>
  );
}
