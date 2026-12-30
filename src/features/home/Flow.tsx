import { createContext, useContext, useId, useMemo, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { palette } from '@/theme';

type Size = { w: number; h: number };
type Box = Size & { x: number; y: number };

const FlowSize = createContext<Size | null>(null);
/** How many thin layers the light fades over, and how much each adds. */
const LAYERS = 32;
const EACH = 0.0195;

/** One smooth line through the whole group, `back` pixels behind its bright edge. */
function edge({ w, h }: Size, back: number): string[] {
  // Down a phone it swings right, left, right; across a laptop it dips, rises and dips.
  const down = h > w * 0.75;
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48;
    const swing = Math.cos(t * Math.PI * 2);
    const [x, y] = down
      ? [w * (0.52 + 0.5 * swing) - back * w, t * h]
      : [t * w, h * (0.52 + 0.56 * swing) - back * h];
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
}

/**
 * Cards that share one curve of red light: it enters the first, runs on through the second and
 * leaves by the last, however they are stacked. Each card shows its own piece of the same drawing.
 */
export function Flow({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const [size, setSize] = useState<Size | null>(null);
  return (
    <FlowSize.Provider value={size}>
      <View
        style={style}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize((s) => (s?.w === w && s.h === h ? s : { w, h }));
        }}
      >
        {children}
      </View>
    </FlowSize.Provider>
  );
}

/** A phone: the three cards stand side by side, each small (ADR-099). */
export const useNarrow = () => useWindowDimensions().width < 760;

/** Where a card sits in the group. Give `onLayout` to the card and `box` to its FlowPiece. */
export function useFlowBox() {
  const [box, setBox] = useState<Box | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.x === x && b.y === y && b.w === w && b.h === h ? b : { x, y, w, h }));
  };
  return { box, onLayout };
}

/** Decoration only: behind the words, clipped by the card's own corners. */
export function FlowPiece({ box }: { box: Box | null }) {
  const size = useContext(FlowSize);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paths = useMemo(() => {
    if (!size) return [];
    const front = edge(size, 0);
    return Array.from({ length: LAYERS }, (_, i) => {
      const far = edge(size, 0.62 * ((i + 1) / LAYERS) ** 1.5).reverse();
      return `M${front.join('L')}L${far.join('L')}Z`;
    });
  }, [size]);
  if (!box || !size) return null;
  const down = size.h > size.w * 0.75;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Svg width="100%" height="100%" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}>
        <Defs>
          <LinearGradient
            id={id}
            gradientUnits="userSpaceOnUse"
            x1={0}
            y1={0}
            x2={down ? 0 : size.w}
            y2={down ? size.h : 0}
          >
            <Stop offset={0} stopColor={palette.signal} stopOpacity={EACH} />
            <Stop offset={0.6} stopColor={palette.signal} stopOpacity={EACH * 0.85} />
            <Stop offset={1} stopColor={palette.signal} stopOpacity={EACH * 0.7} />
          </LinearGradient>
        </Defs>
        {paths.map((d, i) => (
          <Path key={i} d={d} fill={`url(#${id})`} />
        ))}
      </Svg>
    </View>
  );
}
