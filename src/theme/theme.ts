import { palette } from './tokens';

export type ColorSchemeName = 'light' | 'dark';

/**
 * Light mode (the default, ADR-099): a pink page like an early sky, near-white cards, red for
 * whatever does something. No black cards on it. Dark mode: a near-black canvas with white text.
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
      raised: dark ? palette.ink2 : palette.petal,
      line: dark ? palette.lineDark : palette.lineLight,
      statusBar: (dark ? 'light' : 'dark') as 'light' | 'dark',
    },
  };
}

export type Theme = ReturnType<typeof makeTheme>;
