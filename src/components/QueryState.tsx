import { useNetInfo } from '@react-native-community/netinfo';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { UserFacingError } from '@/lib/backend/types';
import { palette, space } from '@/theme';

import { Card } from './Card';
import { RefreshCw, WifiOff } from './icons';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';
import { Skeleton } from './Skeleton';

/** Paper shimmer placeholders shaped like the content that is loading (spec 8.5). */
export function LoadingCards({ count = 3, height = 120 }: { count?: number; height?: number }) {
  return (
    <View style={styles.stack} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} radius={20} />
      ))}
    </View>
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;
  return 'Something went wrong on our side.';
}

/** Error card with a retry, or an offline card when the device has no connection. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const net = useNetInfo();
  const offline = net.isConnected === false;
  return (
    <Card variant="ink" contentStyle={styles.card}>
      {offline ? <WifiOff color={palette.signal} size={28} /> : null}
      <Text variant="h2">{offline ? 'You are offline' : 'That did not load'}</Text>
      <Text tone="secondary">
        {offline ? 'Reconnect and try again. Nothing you did was lost.' : errorMessage(error)}
      </Text>
      {onRetry ? (
        <PillButton label="Try again" variant="signal" iconLeft={RefreshCw} onPress={onRetry} />
      ) : null}
    </Card>
  );
}

/** Renders loading / error / content for a TanStack query result. */
export function QueryView<T>({
  query,
  loading,
  children,
}: {
  query: { data: T | undefined; isPending: boolean; error: unknown; refetch: () => unknown };
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <>{loading ?? <LoadingCards />}</>;
  if (query.error || query.data === undefined) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <>{children(query.data)}</>;
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  card: { gap: space.sm, alignItems: 'flex-start' },
});
