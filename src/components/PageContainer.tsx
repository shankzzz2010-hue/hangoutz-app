import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { layout } from '@/theme';

/** The widest a page's content gets on large screens. */
export const PAGE_MAX_WIDTH = 1240;

/**
 * The one page container (master overhaul 2026-12-18): full width up to PAGE_MAX_WIDTH, centred,
 * with the same side padding everywhere. Header, tiles, filters and grids all sit inside one of
 * these, so they always share the same left and right edges at any window size or zoom.
 * (The old Ideas screen capped its header at 1200px without centring it, while the grid ran the
 * full window, which left dead space and misaligned edges on laptops.)
 */
export function PageContainer({
  children,
  style,
  padded = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  return <View style={[styles.box, padded && styles.padded, style]}>{children}</View>;
}

/** Content width inside a PageContainer for a given window width. */
export function pageContentWidth(windowWidth: number, padded = true): number {
  const pad = padded ? layout.screenPadding * 2 : 0;
  return Math.max(0, Math.min(windowWidth, PAGE_MAX_WIDTH) - pad);
}

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: PAGE_MAX_WIDTH, alignSelf: 'center' },
  padded: { paddingHorizontal: layout.screenPadding },
});
