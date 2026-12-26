import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, space, useReducedMotion, useTheme } from '@/theme';

import { X } from './icons';
import { PressableScale } from './primitives/PressableScale';
import { SurfaceContext } from './primitives/Surface';
import { Text } from './primitives/Text';

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/**
 * A sheet that slides up from the bottom (filters, status pickers). Tapping the backdrop or
 * the close button dismisses it; Android back does too. The backdrop and sheet are siblings,
 * so no button sits inside another.
 */
export function BottomSheet({ visible, onClose, title, children }: Props) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { dark } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      aria-label={title}
      animationType={reduced ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <SurfaceContext value={dark ? 'dark' : 'light'}>
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: dark ? palette.ink2 : palette.paper,
                paddingBottom: Math.max(insets.bottom, space.md),
              },
            ]}
            accessibilityViewIsModal
          >
            <View style={styles.handle} />
            <View style={styles.head}>
              <Text variant="h3" accessibilityRole="header" style={styles.flex}>
                {title}
              </Text>
              <PressableScale
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={`Close ${title}`}
                style={styles.close}
              >
                <X size={20} color={dark ? palette.white : palette.ink} />
              </PressableScale>
            </View>
            <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
          </View>
        </SurfaceContext>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingHorizontal: space.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.muted,
    marginTop: space.xs,
  },
  head: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.sm },
  flex: { flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { gap: space.sm, paddingBottom: space.sm },
});
