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
        backgroundColor: dark ? 'rgba(26,23,22,0.78)' : 'rgba(255,255,255,0.84)',
        backdropFilter: 'blur(22px) saturate(1.7)',
        WebkitBackdropFilter: 'blur(22px) saturate(1.7)',
      })
    : { backgroundColor: dark ? 'rgba(30,28,26,0.97)' : 'rgba(255,255,255,0.97)' };
}

/** Cards and rows on the page: a fine border, light from above, a soft shadow below. */
export function surfaceStyle(dark: boolean): ViewStyle {
  return {
    backgroundColor: dark ? palette.ink2 : palette.white,
    borderWidth: 1,
    borderColor: dark ? 'rgba(255,240,232,0.11)' : palette.lineLight,
    ...css(
      dark
        ? {
            backgroundImage: 'linear-gradient(165deg, #262120 0%, #1B1817 46%, #161413 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07), 0 10px 28px rgba(0,0,0,0.32)',
          }
        : {
            backgroundImage: 'linear-gradient(170deg, #FFFFFF 0%, #FFFFFF 55%, #FBF7F3 100%)',
            boxShadow: '0 1px 2px rgba(19,18,17,0.04), 0 10px 26px rgba(80,30,20,0.07)',
          },
    ),
  };
}

/** Red, with a glow of its own. White on both ends of it passes AA. */
export const redGlow: ViewStyle = css({
  backgroundImage: 'linear-gradient(180deg, #E3141F 0%, #C20E18 100%)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), 0 6px 20px rgba(227,20,31,0.34)',
});

/** The one big way in: ink warmed by red from below, with a breath of violet at the far corner. */
export const heroSurface: ViewStyle = {
  backgroundColor: palette.ink2,
  borderWidth: 1,
  borderColor: 'rgba(255,120,110,0.28)',
  ...css({
    backgroundImage:
      'radial-gradient(120% 90% at 100% 0%, rgba(124,58,237,0.20) 0%, rgba(124,58,237,0) 55%), radial-gradient(130% 110% at 0% 100%, rgba(227,20,31,0.42) 0%, rgba(227,20,31,0) 62%), linear-gradient(160deg, #241E1D 0%, #141211 100%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.10), 0 16px 44px rgba(165,13,22,0.22)',
  }),
};

/** Lifts a little under a mouse. The movement is in webStyles, which also honours Reduce Motion. */
export const lift = { dataSet: { lift: '1' } } as object;
