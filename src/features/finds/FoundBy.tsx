import { Text } from '@/components';
import type { DraftItem } from '@/lib/backend';
import { useFoundBy } from '@/lib/queries';

/** Credit for the person who told us about it, only when they asked for it. */
export function FoundBy(target: DraftItem) {
  const name = useFoundBy(target).data;
  return name ? (
    <Text variant="caption" tone="secondary">
      {`Found by ${name}`}
    </Text>
  ) : null;
}
