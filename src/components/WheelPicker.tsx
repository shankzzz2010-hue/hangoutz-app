import { useEffect, useRef, type ComponentRef } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { palette, radius } from '@/theme';

import { PressableScale } from './primitives/PressableScale';
import { isDarkSurface, useSurface } from './primitives/Surface';
import { Text } from './primitives/Text';
import { useWheelGuard } from './useWheelGuard';

const ITEM = 44;
const VISIBLE = 5;

type Option<V> = { value: V; label: string };

type Props<V> = {
  options: readonly Option<V>[];
  value: V;
  onChange: (v: V) => void;
  accessibilityLabel: string;
};

/**
 * A scroll wheel: flick to spin, it snaps to the middle row. Tapping a row also picks it, and
 * screen readers get an adjustable control (swipe up/down).
 */
export function WheelPicker<V>({ options, value, onChange, accessibilityLabel }: Props<V>) {
  const dark = isDarkSurface(useSurface());
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  // Keep the wheel on the selected row (first render and outside changes).
  useEffect(() => {
    ref.current?.scrollTo({ y: index * ITEM, animated: false });
  }, [index]);
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );

  useWheelGuard(ref);

  function pickAt(y: number) {
    const i = Math.min(options.length - 1, Math.max(0, Math.round(y / ITEM)));
    ref.current?.scrollTo({ y: i * ITEM, animated: true });
    if (options[i] && options[i].value !== value) onChange(options[i].value);
  }
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    pickAt(e.nativeEvent.contentOffset.y);
  // Browsers have no momentum-end event: settle shortly after scrolling stops.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (Platform.OS !== 'web') return;
    const y = e.nativeEvent.contentOffset.y;
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => pickAt(y), 140);
  };

  const step = (d: number) => {
    const next = options[Math.min(options.length - 1, Math.max(0, index + d))];
    if (next) onChange(next.value);
  };

  return (
    <View
      style={[styles.frame, { backgroundColor: dark ? palette.ink3 : palette.petal }]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: options[index]?.label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <View
        pointerEvents="none"
        style={[styles.band, { backgroundColor: dark ? palette.ink2 : palette.paper2 }]}
      />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        onMomentumScrollEnd={onEnd}
        onScrollEndDrag={Platform.OS === 'web' ? undefined : onEnd}
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={styles.content}
        importantForAccessibility="no-hide-descendants"
        style={Platform.OS === 'web' ? styles.webSnap : undefined}
      >
        {options.map((o, i) => {
          const on = i === index;
          return (
            <PressableScale
              key={String(o.value)}
              onPress={() => {
                ref.current?.scrollTo({ y: i * ITEM, animated: true });
                onChange(o.value);
              }}
              style={styles.item}
              accessible={false}
            >
              <Text
                variant={on ? 'bodyStrong' : 'body'}
                tone={on ? undefined : 'secondary'}
                style={{ opacity: on ? 1 : Math.max(0.35, 1 - Math.abs(i - index) * 0.3) }}
              >
                {o.label}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: ITEM * VISIBLE, borderRadius: radius.card, overflow: 'hidden' },
  band: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: ITEM * Math.floor(VISIBLE / 2),
    height: ITEM,
    borderRadius: 12,
  },
  content: { paddingVertical: ITEM * Math.floor(VISIBLE / 2) },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  // CSS scroll-snap so a flick on the web lands on a row too.
  webSnap: { scrollSnapType: 'y mandatory' } as object,
});
