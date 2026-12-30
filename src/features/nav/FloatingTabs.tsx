import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PulseRing, Text } from '@/components';
import {
  CalendarDays,
  CircleUser,
  Compass,
  House,
  Plus,
  Users,
  type LucideIcon,
} from '@/components/icons';
import { glassStyle, redGlow } from '@/components/glass';
import { useNav } from '@/components/navScroll';
import { fonts, palette, space, useReducedMotion, useTheme } from '@/theme';

import { bump, tick } from './haptic';
import { HOLD, MAKE, type Shortcut } from './shortcuts';
import { useBadges, type Badge } from './useBadges';

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  home: { label: 'Home', icon: House },
  ideas: { label: 'Explore', icon: Compass },
  plans: { label: 'Plans', icon: CalendarDays },
  community: { label: 'Friends', icon: Users },
  profile: { label: 'Profile', icon: CircleUser },
};

const BIG = 62;
const SMALL = 48;
const PAD = 5;
/** Room at the end of the bar for the red button that rests on it (ADR-099). */
const END = 62;
const MS = 240;
const SPRING = { damping: 20, stiffness: 240, mass: 0.8 };
const ROW = 52;
const MENU_W = 236;

/** How much room a page leaves at its end so nothing hides behind the bar. */
export const FLOATING_SPACE = BIG + space.xl;

/**
 * The tab bar (ADR-077): a floating pill of soft glass that shrinks while you read, a highlight
 * that slides to the tab you chose, icons that bounce, and a red button that grows into a menu.
 * Holding a tab opens its shortcuts in the same menu. Reduce Motion keeps all of it and moves none.
 */
export function FloatingTabs({
  state,
  emitter,
  navigateToTab,
  above = false,
}: Pick<BottomTabBarProps, 'state' | 'emitter' | 'navigateToTab'> & {
  /** Shown on a page above the tabs, so even the tab that is lit goes somewhere. */
  above?: boolean;
}) {
  const { dark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const small = useNav((s) => s.small);
  const badges = useBadges();
  const routes = state.routes.filter((r) => TABS[r.name]);
  const active = Math.max(
    0,
    routes.findIndex((r) => r.key === state.routes[state.index]?.key),
  );
  const [width, setWidth] = useState(0);
  const [menu, setMenu] = useState<{ title: string; items: readonly Shortcut[] } | null>(null);

  const size = useSharedValue(0);
  const at = useSharedValue(active);
  useEffect(() => {
    size.set(reduced ? Number(small) : withTiming(Number(small), { duration: MS }));
  }, [small, reduced, size]);
  useEffect(() => {
    at.set(reduced ? active : withSpring(active, SPRING));
  }, [active, reduced, at]);

  const slot = (width - PAD - END) / Math.max(1, routes.length);
  const pill = useAnimatedStyle(() => ({ height: interpolate(size.get(), [0, 1], [BIG, SMALL]) }));
  const glow = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * slot }] }));
  const whole = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(size.get(), [0, 1], [1, 0.94]) }],
  }));

  const press = (route: (typeof routes)[number], focused: boolean) => {
    setMenu(null);
    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (focused && !above) {
      // Again: to the top. At the top already, Explore puts you in the search box.
      const moved = useNav.getState().toTop?.() ?? false;
      if (!moved && route.name === 'ideas') router.setParams({ go: 'search' });
      tick();
      return;
    }
    if (!e.defaultPrevented) {
      tick();
      navigateToTab(route.key);
    }
  };

  return (
    <>
      {menu ? (
        <Pressable
          style={styles.scrim}
          onPress={() => setMenu(null)}
          accessibilityRole="button"
          accessibilityLabel="Close the menu"
        />
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.host, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
      >
        <Animated.View style={[styles.row, whole]} pointerEvents="box-none">
          <View
            role="navigation"
            aria-label="Main"
            style={[styles.shadow, styles.grow, { borderRadius: BIG / 2 }]}
          >
            <Animated.View
              accessibilityRole="tablist"
              onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
              style={[styles.pill, glassStyle(dark), { borderColor: colors.line }, pill]}
            >
              {width > 0 ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.glow,
                    {
                      width: slot,
                      backgroundColor: dark ? 'rgba(255,90,97,0.17)' : palette.blush,
                    },
                    glow,
                  ]}
                />
              ) : null}
              {routes.map((r, i) => (
                <Tab
                  key={r.key}
                  name={r.name}
                  focused={i === active}
                  small={small}
                  badge={badges[r.name]}
                  onPress={() => press(r, i === active)}
                  onHold={() => {
                    const items = HOLD[r.name];
                    if (!items) return;
                    bump();
                    setMenu({ title: TABS[r.name]!.label, items });
                  }}
                />
              ))}
            </Animated.View>
          </View>
          <Make
            menu={menu}
            onOpen={() => {
              bump();
              setMenu({ title: 'Make something', items: MAKE });
            }}
            onClose={() => setMenu(null)}
          />
        </Animated.View>
      </View>
    </>
  );
}

function Tab(props: {
  name: string;
  focused: boolean;
  small: boolean;
  badge: Badge | undefined;
  onPress: () => void;
  onHold: () => void;
}) {
  const { dark } = useTheme();
  const reduced = useReducedMotion();
  const { label, icon: Icon } = TABS[props.name]!;
  const { focused, small, badge } = props;
  const pop = useSharedValue(1);
  const shut = useSharedValue(0);
  useEffect(() => {
    shut.set(reduced ? Number(small) : withTiming(Number(small), { duration: MS }));
  }, [small, reduced, shut]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const words = useAnimatedStyle(() => ({
    opacity: interpolate(shut.get(), [0, 0.6], [1, 0], 'clamp'),
    height: interpolate(shut.get(), [0, 1], [15, 0]),
  }));
  const colour = focused
    ? dark
      ? palette.signalOnDark
      : palette.signalText
    : dark
      ? palette.muted
      : palette.mutedInk;
  return (
    <Pressable
      onPress={() => {
        if (!reduced)
          pop.set(withSequence(withTiming(0.82, { duration: 70 }), withSpring(1, { damping: 9, stiffness: 320 }))); // prettier-ignore
        props.onPress();
      }}
      onLongPress={props.onHold}
      delayLongPress={380}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      aria-selected={focused}
      accessibilityLabel={badge ? `${label}, ${badge.says}` : label}
      accessibilityHint="Hold for shortcuts"
      style={styles.tab}
    >
      <Animated.View style={bounce}>
        <Icon
          size={22}
          color={colour}
          strokeWidth={focused ? 2.2 : 1.8}
          fill={focused ? colour : 'transparent'}
          fillOpacity={focused ? (dark ? 0.18 : 0.9) : 0}
        />
        {badge ? (
          <View aria-hidden style={badge.dot ? styles.dot : styles.badge}>
            <PulseRing size={18} />
            {badge.dot ? null : (
              <Text variant="caption" tone="white" maxFontSizeMultiplier={1} style={styles.count}>
                {badge.count > 9 ? '9+' : badge.count}
              </Text>
            )}
          </View>
        ) : null}
      </Animated.View>
      <Animated.View style={[styles.words, words]}>
        <Text
          variant="caption"
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}
          style={[styles.label, { color: colour }, focused && { fontFamily: fonts.bodySemi }]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** The red button and the menu it becomes: one shape that grows, not a second thing on top. */
function Make({
  menu,
  onOpen,
  onClose,
}: {
  menu: { title: string; items: readonly Shortcut[] } | null;
  onOpen: () => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const open = useSharedValue(0);
  // The last list stays while the menu shuts, or it would empty before it is small.
  const [last, setLast] = useState(menu);
  if (menu && menu !== last) setLast(menu);
  const shown = menu ?? last;
  const height = (shown?.items.length ?? 0) * ROW + 52;
  useEffect(() => {
    const to = menu ? 1 : 0;
    open.set(reduced ? to : withTiming(to, { duration: menu ? 260 : 200 }));
  }, [menu, reduced, open]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !menu) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu, onClose]);

  const shape = useAnimatedStyle(() => {
    const t = open.get();
    const e = 1 - (1 - t) ** 3;
    return {
      width: BIG - 6 + (MENU_W - BIG + 6) * e,
      height: BIG - 6 + (height - BIG + 6) * e,
      borderRadius: interpolate(e, [0, 1], [(BIG - 6) / 2, 26]),
    };
  });
  const plus = useAnimatedStyle(() => ({
    opacity: interpolate(open.get(), [0, 0.4], [1, 0], 'clamp'),
    transform: [{ rotate: `${open.get() * 90}deg` }],
  }));
  const list = useAnimatedStyle(() => ({
    opacity: interpolate(open.get(), [0.45, 1], [0, 1], 'clamp'),
    transform: [{ translateY: (1 - open.get()) * 10 }],
  }));

  return (
    <View style={styles.make} pointerEvents="box-none">
      <Animated.View style={[styles.shadow, styles.grown, shape]}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.list, list]}
          pointerEvents={menu ? 'auto' : 'none'}
        >
          {menu ? (
            <>
              <Text variant="caption" tone="white" style={styles.menuTitle}>
                {menu.title}
              </Text>
              {menu.items.map((m) => (
                <Pressable
                  key={m.label}
                  onPress={() => {
                    tick();
                    onClose();
                    router.push(m.to);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.item, pressed && styles.itemOn]}
                >
                  <m.icon size={20} color={palette.white} strokeWidth={2} />
                  <Text variant="bodyStrong" tone="white" numberOfLines={1}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : null}
        </Animated.View>
        {menu ? null : (
          <Pressable
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel="Make something"
            accessibilityState={{ expanded: false }}
            aria-expanded={false}
            style={[StyleSheet.absoluteFill, styles.center]}
          >
            <Animated.View style={plus}>
              <Plus size={26} color={palette.white} strokeWidth={2.4} />
            </Animated.View>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(19,18,17,0.35)' },
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: space.sm,
  },
  row: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
  },
  grow: { flex: 1 },
  shadow: {
    shadowColor: palette.ink,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  pill: {
    flexDirection: 'row',
    borderRadius: BIG / 2,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: PAD,
    paddingRight: END,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: BIG / 2 },
  tab: {
    flex: 1,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? ({ userSelect: 'none', WebkitTouchCallout: 'none' } as object)
      : {}),
  },
  words: { overflow: 'hidden', justifyContent: 'flex-end' },
  label: { fontSize: 11, lineHeight: 14 },
  dot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: palette.signal,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -11,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.signalText,
  },
  count: { fontSize: 11, lineHeight: 14, fontFamily: fonts.bodySemi },
  // Its own room in the row stays the size of the button; the menu grows up and to the left.
  make: { position: 'absolute', right: 0, bottom: 14, width: BIG - 6, height: BIG - 6 },
  // On red the shadow is red: ink under it looks like a smudge.
  grown: {
    shadowColor: palette.signalDeep,
    shadowOpacity: 0.35,
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: palette.signalText,
    overflow: 'hidden',
    ...redGlow,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  list: { paddingTop: space.sm, paddingHorizontal: space.xs },
  menuTitle: { opacity: 0.85, paddingHorizontal: space.sm, height: 28 },
  item: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: 16,
  },
  itemOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
});
