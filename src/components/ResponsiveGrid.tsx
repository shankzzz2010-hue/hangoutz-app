import { Children, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { space } from '@/theme';

type Props = {
  children: ReactNode;
  /** Columns on a phone (narrower than `wideAt`). */
  min?: number;
  /** Columns once the grid itself is at least `wideAt` wide (laptops, tablets). */
  max?: number;
  wideAt?: number;
  gap?: number;
};

/**
 * Tiles in rows: two across on a phone, three on a laptop. Measures its own width rather than the
 * window, so it fits inside cards and side panels too. Short last rows keep the tile width.
 */
export function ResponsiveGrid({
  children,
  min = 2,
  max = 3,
  wideAt = 640,
  gap = space.sm,
}: Props) {
  const [width, setWidth] = useState(0);
  const columns = width >= wideAt ? max : min;
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={{ gap }}
    >
      {rows.map((row, r) => (
        <View key={r} style={[styles.row, { gap }]}>
          {row.map((child, c) => (
            <View key={c} style={styles.cell}>
              {child}
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, k) => (
            <View key={`pad-${k}`} style={styles.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  cell: { flex: 1, minWidth: 0 },
});
