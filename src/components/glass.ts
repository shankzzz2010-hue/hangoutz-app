import { Platform, type ViewStyle } from 'react-native';

import { palette } from '@/theme/tokens';

/**
 * The materials (ADR-082): soft glass, a surface that catches the light along its top edge, and the
 * two buttons that glow. Browsers draw the gradients; an app without them keeps the plain colour,
 * so nothing depends on a gradient to be read.
 */
const web = Platform.OS === 'web';
const css = (s: Record<string, string>) => (web ? (s as unknown as ViewStyle) : {});

/** Whatever is behind shows through softly. Where it cannot blur, it is nearly solid instead. */
export function glassStyle(dark: boolean): ViewStyle {
  return web
    ? css({
        backgroundColor: dark ? 'rgba(26,23,22,0.78)' : 'rgba(255,248,248,0.88)',
        backdropFilter: 'blur(22px) saturate(1.7)',
        WebkitBackdropFilter: 'blur(22px) saturate(1.7)',
      })
    : { backgroundColor: dark ? 'rgba(30,28,26,0.97)' : 'rgba(255,248,248,0.98)' };
}

/** Cards and rows on the page: a fine border, light from above, a soft shadow below. */
export function surfaceStyle(dark: boolean): ViewStyle {
  return {
    backgroundColor: dark ? '#131212' : palette.petal,
    borderWidth: 1,
    borderColor: dark ? 'rgba(255,240,232,0.11)' : 'rgba(255,255,255,0.95)',
    ...css(
      dark
        ? {
            backgroundImage: 'linear-gradient(165deg, #1B1A1A 0%, #121111 50%, #0D0C0C 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07), 0 10px 28px rgba(0,0,0,0.32)',
          }
        : {
            backgroundImage: 'linear-gradient(170deg, #FFFCFC 0%, #FFF8F8 60%, #FFF1F2 100%)',
            boxShadow: '0 1px 2px rgba(158,10,30,0.06), 0 8px 22px rgba(190,30,55,0.11)',
          },
    ),
  };
}

/** Red, with a glow of its own. White on both ends of it passes AA. */
export const redGlow: ViewStyle = css({
  backgroundImage: 'linear-gradient(180deg, #DC0A2B 0%, #BE0722 100%)',
  boxShadow: '0 5px 14px rgba(190,10,40,0.26)',
});

/** The one big way in. Dark: near black, with the red sweep drawn over it. Light: a card like the rest. */
export const heroSurface = (dark: boolean): ViewStyle => ({
  ...surfaceStyle(dark),
  ...(dark ? { backgroundColor: '#0F0E0E' } : {}),
});

/** The circle behind an icon: soft pink with the icon in red, or solid red on dark. */
export const disc = (dark: boolean): { backgroundColor: string; icon: string } =>
  dark
    ? { backgroundColor: palette.signal, icon: palette.white }
    : { backgroundColor: palette.blushDeep, icon: palette.signalText };

/** Lifts a little under a mouse. The movement is in webStyles, which also honours Reduce Motion. */
export const lift = { dataSet: { lift: '1' } } as object;
