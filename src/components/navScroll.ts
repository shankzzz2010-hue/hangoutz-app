import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useRef } from 'react';
import type { ComponentRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { create } from 'zustand';

type Scroller = ComponentRef<typeof ScrollView>;

/** Room the floating tab bar needs at the end of a page. Zero on screens with no tabs. */
export const TabBarSpace = createContext(0);
export const useTabBarSpace = () => useContext(TabBarSpace);

type NavState = {
  /** Reading on: the tab bar is small and out of the way. */
  small: boolean;
  setSmall: (small: boolean) => void;
  /** Takes the tab in front to its top. False when it is there already. */
  toTop: (() => boolean) | null;
};
export const useNav = create<NavState>((set) => ({
  small: false,
  setSmall: (small) => set((s) => (s.small === small ? s : { small })),
  toTop: null,
}));

const MOVED = 10;
const NEAR_TOP = 48;

/**
 * For the scroller of a tab's main screen: the tab bar shrinks while reading down and comes back
 * the moment they turn round, and tapping the tab again goes to the top (ADR-077).
 */
export function useNavScroll(): {
  ref: React.RefObject<Scroller | null>;
  y: SharedValue<number>;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
} {
  const inTabs = useTabBarSpace() > 0;
  const ref = useRef<Scroller>(null);
  const y = useSharedValue(0);
  const last = useRef(0);
  const now = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (!inTabs) return;
      const toTop = () => {
        if (now.current < NEAR_TOP) return false;
        ref.current?.scrollTo({ y: 0, animated: true });
        return true;
      };
      useNav.setState({ toTop, small: false });
      return () => {
        if (useNav.getState().toTop === toTop) useNav.setState({ toTop: null, small: false });
      };
    }, [inTabs]),
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const at = contentOffset.y;
      y.set(at);
      now.current = at;
      if (!inTabs) return;
      const { setSmall } = useNav.getState();
      // Both ends: the top, and the bounce at the bottom, are not reading.
      if (at < NEAR_TOP) setSmall(false);
      else if (at + layoutMeasurement.height < contentSize.height - 4) {
        if (at > last.current + MOVED) setSmall(true);
        else if (at < last.current - MOVED) setSmall(false);
        else return;
      }
      last.current = at;
    },
    [inTabs, y],
  );
  return { ref, y, onScroll };
}
