import { Heart } from '@/components/icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';

import { layout, palette, radius, useReducedMotion, useTheme } from '@/theme';

import { surfaceColors, useSurface } from './primitives/Surface';

type Props = {
  hearted: boolean;
  /**
   * Called with the new value. The button flips immediately (optimistic). If this returns a
   * promise that rejects, the button rolls back to the previous state.
   */
  onToggle: (next: boolean) => void | Promise<unknown>;
  /** What is being hearted, for screen readers: "Heart Tiong Bahru Bakery". */
  subject: string;
  /** `overlay` sits on photos: translucent ink circle behind the glyph. */
  appearance?: 'plain' | 'overlay';
  size?: number;
  onError?: (error: unknown) => void;
};

/** Outline -> filled red heart with a scale bounce. Optimistic with rollback. */
export function HeartButton({
  hearted,
  onToggle,
  subject,
  appearance = 'plain',
  size = 22,
  onError,
}: Props) {
  const reduced = useReducedMotion();
  const surface = surfaceColors[useSurface()];
  // `pending` holds the optimistic value until the parent's prop catches up.
  const [pending, setPending] = useState<boolean | null>(null);
  const shown = pending ?? hearted;
  if (pending !== null && pending === hearted) setPending(null);

  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const press = () => {
    const next = !shown;
    setPending(next);
    if (next && !reduced) {
      scale.set(withSequence(withSpring(1.3, { damping: 6, stiffness: 400 }), withSpring(1)));
    }
    let result: void | Promise<unknown>;
    try {
      result = onToggle(next);
    } catch (e) {
      setPending(null);
      onError?.(e);
      return;
    }
    if (result instanceof Promise) {
      result.catch((e: unknown) => {
        setPending(null);
        onError?.(e);
      });
    }
  };

  const { dark } = useTheme();
  const over = appearance === 'overlay';
  const outline = over ? (dark ? palette.white : palette.signalText) : surface.icon;
  const box = layout.minTouch;

  return (
    <Pressable
      onPress={press}
      accessibilityLabel={`Heart ${subject}`}
      {...toggleA11y(shown)}
      hitSlop={4}
      style={[
        styles.box,
        { width: box, height: box },
        over && (dark ? styles.overlay : styles.overlayLight),
      ]}
    >
      <Animated.View style={style}>
        <Heart
          size={size}
          strokeWidth={1.75}
          color={shown ? palette.signal : outline}
          fill={shown ? palette.signal : 'transparent'}
        />
      </Animated.View>
    </Pressable>
  );
}

/**
 * 'togglebutton' is a native-only role: on web it would leak as an invalid ARIA role and
 * the state would be lost. Web gets the standard button + aria-pressed pattern instead.
 */
export function toggleA11y(on: boolean): Record<string, unknown> {
  return Platform.OS === 'web'
    ? { role: 'button', 'aria-pressed': on }
    : { accessibilityRole: 'togglebutton', accessibilityState: { checked: on } };
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  overlay: { backgroundColor: 'rgba(17,18,20,0.55)' },
  overlayLight: { backgroundColor: 'rgba(255,250,250,0.92)' },
});
