import { palette } from './tokens';

export type ColorSchemeName = 'light' | 'dark';

/**
 * Light mode: a white canvas with ink text, paper and ink cards on top (the Eventbrite-like
 * look). Dark mode: a near-black canvas with white text. Cards keep their own colours in both,
 * so red, ink and paper stay the only palette.
 */
export function makeTheme(scheme: ColorSchemeName) {
  const dark = scheme === 'dark';
  return {
    scheme,
    dark,
    colors: {
      ...palette,
      background: dark ? palette.canvasDark : palette.canvasLight,
      /** Text and icons placed directly on the canvas. */
      onBackground: dark ? palette.white : palette.ink,
      onBackgroundMuted: dark ? palette.muted : palette.mutedInk,
      /** Raised surfaces sitting directly on the canvas (search bar, list rows). */
      raised: dark ? palette.ink2 : palette.white,
      line: dark ? palette.lineDark : palette.lineLight,
      statusBar: (dark ? 'light' : 'dark') as 'light' | 'dark',
    },
  };
}

export type Theme = ReturnType<typeof makeTheme>;
