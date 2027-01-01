import { useEffect, useState, type ComponentProps } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Check } from '@/components/icons';
import { palette, radius, useReducedMotion } from '@/theme';

import { PillButton } from './PillButton';
import { Text } from './primitives/Text';
import { useToast } from './Toast';

type Props = Omit<ComponentProps<typeof PillButton>, 'onPress' | 'href' | 'loading'> & {
  /** Does the copying. Answers false when nothing was copied (it was shared another way). */
  copy: () => Promise<boolean>;
};

const SHOWN_MS = 1300;

/**
 * A button that copies something and says so on itself: it flashes red with a tick and "Copied".
 * A toast alone is not enough, because a sheet covers it. Use this for every copy button.
 */
export function CopyButton({ copy, ...pill }: Props) {
  const toast = useToast();
  const [flash, setFlash] = useState(0);
  const end = () => setFlash(0);

  async function press() {
    try {
      if (!(await copy())) return;
      setFlash((n) => n + 1);
      AccessibilityInfo.announceForAccessibility('Copied');
    } catch {
      toast('Could not copy it');
    }
  }

  return (
    <View style={pill.fullWidth ? styles.full : styles.fit}>
      <PillButton {...pill} onPress={() => void press()} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityLiveRegion="polite">
        {flash ? <Flash key={flash} onDone={end} /> : null}
      </View>
    </View>
  );
}

function Flash({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  const size = useSharedValue(1);

  useEffect(() => {
    if (!reduced) {
      shown.set(
        withSequence(
          withTiming(1, { duration: 90 }),
          withDelay(SHOWN_MS - 340, withTiming(0, { duration: 250 })),
        ),
      );
      size.set(withSequence(withTiming(1.08, { duration: 110 }), withTiming(1, { duration: 160 })));
    }
    const done = setTimeout(onDone, SHOWN_MS);
    return () => clearTimeout(done);
    // Once per flash: a new tap mounts a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: size.get() }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.flash, style]}>
      <Check color={palette.white} size={16} strokeWidth={2.5} />
      <Text variant="bodyStrong" style={styles.label} numberOfLines={1}>
        Copied
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fit: { alignSelf: 'flex-start' },
  full: { alignSelf: 'stretch' },
  flash: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.pill,
    backgroundColor: palette.signal,
  },
  label: { color: palette.white, fontSize: 13, lineHeight: 18 },
});
