import { createContext, useContext, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { layout } from '@/theme';

const BentoContext = createContext<{ width: number; gap: number }>({
  width: 0,
  gap: layout.bentoGap,
});

type GridProps = {
  children: ReactNode;
  gap?: number;
  style?: StyleProp<ViewStyle>;
};

type ItemProps = {
  children: ReactNode;
  /** Columns to span: 1 (half width) or 2 (full width). */
  span?: 1 | 2;
  /** width / height, e.g. 1 for square, 0.8 for a tall card. Omit to size by content. */
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Two-column bento grid with 12px gaps. Items flow left to right and wrap.
 *
 * Widths are measured, not percentage-based: RN has no calc(), and "50% minus half a gap"
 * is the only way to get pixel-exact gutters. Before the first layout pass, flex-basis
 * keeps items roughly right so there is no flash.
 */
export function BentoGrid({ children, gap = layout.bentoGap, style }: GridProps) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View onLayout={onLayout} style={[{ flexDirection: 'row', flexWrap: 'wrap', gap }, style]}>
      <BentoContext.Provider value={{ width, gap }}>{children}</BentoContext.Provider>
    </View>
  );
}

export function BentoItem({ children, span = 1, aspectRatio, style }: ItemProps) {
  const { width, gap } = useContext(BentoContext);
  const measured = width > 0;
  const itemWidth = span === 2 ? width : (width - gap) / 2;

  return (
    <View
      style={[
        measured ? { width: itemWidth } : { flexBasis: span === 2 ? '100%' : '45%', flexGrow: 1 },
        aspectRatio ? { aspectRatio } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}
