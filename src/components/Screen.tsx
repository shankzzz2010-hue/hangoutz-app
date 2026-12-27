import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { layout, useTheme } from '@/theme';

import { Ambient } from './Ambient';
import { CollapsingBar } from './CollapsingBar';
import { useNavScroll, useTabBarSpace } from './navScroll';
import { PAGE_MAX_WIDTH } from './PageContainer';
import { SurfaceContext } from './primitives/Surface';

type Props = {
  children: ReactNode;
  /** Wrap content in a ScrollView. Use false for screens that host their own virtualised list. */
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  /** Remove the 20px padding, e.g. for full-bleed maps. */
  bleed?: boolean;
  /** On a tab's main page: the title that stays, small, once the big one has scrolled away. */
  barTitle?: string;
  /** The light in the corners moves, very slowly. Home only. */
  alive?: boolean;
};

/** SafeArea + canvas background + 20px padding. Every screen starts here. */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  bleed,
  barTitle,
  alive = false,
}: Props) {
  const theme = useTheme();
  const main = useRef<ComponentRef<typeof View>>(null);
  // On web, move keyboard and screen-reader focus to the new screen after navigation, so it
  // does not stay on the link that was pressed (which is now hidden).
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') return;
      const el = main.current as unknown as HTMLElement | null;
      if (el && typeof document !== 'undefined' && document.activeElement !== document.body) {
        el.focus({ preventScroll: true });
      }
    }, []),
  );
  // The browser tab, history and bookmarks name the screen: "Lau Pa Sat · Hangoutz". The heading may
  // arrive after its data does, so it is followed while this screen is in front.
  useFocusEffect(
    useCallback(() => {
      const el = main.current as unknown as HTMLElement | null;
      if (Platform.OS !== 'web' || !el || typeof MutationObserver === 'undefined') return;
      const name = () => {
        const h = el.querySelector('h1, [role="heading"][aria-level="1"]')?.textContent?.trim();
        const title = h ? `${h.slice(0, 70)} · Hangoutz` : 'Hangoutz';
        if (document.title !== title) document.title = title;
      };
      name();
      const seen = new MutationObserver(name);
      seen.observe(el, { childList: true, characterData: true, subtree: true });
      return () => seen.disconnect();
    }, []),
  );
  const { ref: scroller, y: scrolled, onScroll } = useNavScroll();
  const under = useTabBarSpace();
  const padding = bleed ? 0 : layout.screenPadding;
  const content = scroll ? (
    <ScrollView
      ref={scroller}
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[
        { padding, paddingBottom: padding + 24 },
        // One page width on laptops, so moving between tabs never jumps the edges.
        !bleed && styles.page,
        contentStyle,
        under > 0 && { paddingBottom: under + padding },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, { padding }, contentStyle]}>{children}</View>
  );

  return (
    <SurfaceContext.Provider value={theme.dark ? 'canvasDark' : 'canvas'}>
      <SafeAreaView
        edges={edges}
        style={[styles.fill, { backgroundColor: theme.colors.background }]}
      >
        <Ambient alive={alive} />
        <View ref={main} role="main" tabIndex={-1} style={[styles.fill, styles.noOutline]}>
          {content}
          {barTitle && scroll ? <CollapsingBar title={barTitle} y={scrolled} /> : null}
        </View>
      </SafeAreaView>
    </SurfaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { width: '100%', maxWidth: PAGE_MAX_WIDTH, alignSelf: 'center' },
  // The focus target is the whole screen; its focus ring would only frame the page.
  noOutline: Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : {},
});
