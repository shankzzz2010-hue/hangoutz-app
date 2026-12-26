import type { LucideIcon } from '@/components/icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motion, palette, radius, space, useReducedMotion } from '@/theme';

import { SurfaceContext } from './primitives/Surface';
import { Text } from './primitives/Text';

type ToastOptions = {
  icon?: LucideIcon;
  /** One button in the pill, such as Undo. The pill then stays a little longer. */
  action?: { label: string; onPress: () => void };
};
type ToastState = ({ id: number; message: string } & ToastOptions) | null;

const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => {
  if (__DEV__) console.warn('useToast() called outside <ToastProvider>');
});

/** `const toast = useToast(); toast('Link copied')` */
export function useToast() {
  return useContext(ToastContext);
}

/** Dark ink pill at the bottom for 2.5s. One at a time: a new toast replaces the old. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const counter = useRef(0);

  const show = useCallback((message: string, options?: ToastOptions) => {
    counter.current += 1;
    setToast({ id: counter.current, message, ...options });
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onDone={() => setToast(null)} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: NonNullable<ToastState>; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);

  const stay = toast.action ? motion.toastMs * 2.4 : motion.toastMs;

  useEffect(() => {
    if (!reduced) p.set(withTiming(1, { duration: 200 }));
    const hide = setTimeout(() => p.set(withTiming(0, { duration: reduced ? 0 : 200 })), stay);
    const done = setTimeout(onDone, stay + 220);
    return () => {
      clearTimeout(hide);
      clearTimeout(done);
    };
  }, [onDone, p, reduced, stay]);

  const style = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: (1 - p.get()) * 16 }],
  }));
  const Icon = toast.icon;

  return (
    <View
      pointerEvents={toast.action ? 'box-none' : 'none'}
      style={[styles.host, { bottom: insets.bottom + ABOVE_TABS }]}
    >
      <SurfaceContext.Provider value="dark">
        <Animated.View style={[styles.pill, style]} accessibilityLiveRegion="polite">
          {Icon ? <Icon color={palette.white} size={18} strokeWidth={1.75} /> : null}
          <Text variant="bodyStrong" style={styles.message}>
            {toast.message}
          </Text>
          {toast.action ? (
            <Pressable
              onPress={() => {
                toast.action?.onPress();
                onDone();
              }}
              accessibilityRole="button"
              hitSlop={12}
            >
              <Text variant="bodyStrong" style={styles.action}>
                {toast.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </SurfaceContext.Provider>
    </View>
  );
}

/** Clear of the floating tab bar. */
const ABOVE_TABS = 92;

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: palette.ink,
    borderWidth: 1,
    borderColor: palette.ink3,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    maxWidth: 360,
  },
  message: { flexShrink: 1 },
  action: { textDecorationLine: 'underline' },
});
