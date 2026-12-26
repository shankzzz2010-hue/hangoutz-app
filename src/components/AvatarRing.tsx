import { useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { palette, useTheme } from '@/theme';

/** friend: red. close: purplish red. seen: grey, once it has been opened. */
export type RingTone = 'friend' | 'close' | 'seen';

const STOPS: Record<RingTone, [string, string, string]> = {
  friend: [palette.ringFriend, palette.signal, palette.signalDeep],
  close: [palette.signal, palette.ringCloseMid, palette.ringClose],
  seen: ['', '', ''],
};

/** A coloured ring around a picture that has a plan behind it. The words around it say so too. */
export function AvatarRing({
  size,
  tone,
  children,
}: {
  /** Of the picture inside. */
  size: number;
  tone: RingTone;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const stroke = tone === 'seen' ? 1.5 : 3;
  const outer = size + 12;
  // Its own name each: a ring on a hidden screen would otherwise take the colour away from this one.
  const id = `ring-${useId().replace(/\W/g, '')}`;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={outer} height={outer} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            {STOPS[tone].map((c, i) => (
              <Stop key={i} offset={i / 2} stopColor={c || palette.muted} />
            ))}
          </LinearGradient>
        </Defs>
        <Circle
          cx={outer / 2}
          cy={outer / 2}
          r={(outer - stroke) / 2 - 0.5}
          fill="none"
          stroke={tone === 'seen' ? colors.onBackgroundMuted : `url(#${id})`}
          strokeOpacity={tone === 'seen' ? 0.5 : 1}
          strokeWidth={stroke}
        />
      </Svg>
      {children}
    </View>
  );
}
