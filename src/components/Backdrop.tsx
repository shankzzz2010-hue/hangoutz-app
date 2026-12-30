import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { palette } from '@/theme';

/**
 * The light page (ADR-099): an early pink sky with two clouds in the corner, behind every screen.
 * It holds still while the page scrolls. Decoration only.
 */
export const Backdrop = memo(function Backdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <LinearGradient
        colors={['#FFF4F3', palette.canvasLight, palette.blush]}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Svg style={styles.clouds} width={360} height={230} viewBox="0 0 360 230">
        <Path
          d="M30 230C30 196 52 176 82 178C88 142 122 122 154 130C172 88 226 74 262 104C296 96 336 112 360 146V230Z"
          fill="#FBD3D6"
          opacity={0.6}
        />
        <Path
          d="M214 230C212 190 238 166 270 168C282 140 326 128 360 146V230Z"
          fill="#F9C4C8"
          opacity={0.55}
        />
      </Svg>
      <LinearGradient colors={['rgba(255,240,240,0)', palette.canvasLight]} style={styles.haze} />
    </View>
  );
});

const styles = StyleSheet.create({
  clouds: { position: 'absolute', top: 60, right: -30 },
  // The clouds have no hard floor: they melt into the page.
  haze: { position: 'absolute', top: 170, right: 0, width: 400, height: 130 },
});
