import { Platform, StyleSheet, View } from 'react-native';

import { answerConfirm, useConfirmRequest } from '@/lib/confirm';
import { space } from '@/theme';

import { BottomSheet } from './BottomSheet';
import { PillButton } from './PillButton';
import { Text } from './primitives/Text';

/** Shows confirm() requests on web as a sheet. Mounted once at the root. */
export function ConfirmHost() {
  const request = useConfirmRequest((s) => s.request);
  if (Platform.OS !== 'web') return null;
  return (
    <BottomSheet
      visible={!!request}
      onClose={() => answerConfirm(false)}
      title={request?.title ?? ''}
    >
      <View style={styles.stack}>
        {request?.message ? <Text tone="secondary">{request.message}</Text> : null}
        <View style={styles.row}>
          <PillButton label="Cancel" variant="ghost" onPress={() => answerConfirm(false)} />
          <PillButton
            label={request?.confirmLabel ?? 'OK'}
            variant={request?.destructive ? 'signal' : 'ink'}
            onPress={() => answerConfirm(true)}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end', flexWrap: 'wrap' },
});
