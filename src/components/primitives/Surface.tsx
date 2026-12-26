import { createContext, useContext } from 'react';

import { palette } from '@/theme';

/**
 * What a piece of content is sitting on. Cards provide it; Text and other components read
 * it to pick an accessible colour automatically (see the contrast test for the pairs).
 */
export type Surface = 'light' | 'dark' | 'signal' | 'canvas' | 'canvasDark';

export const SurfaceContext = createContext<Surface>('canvas');

export function useSurface(): Surface {
  return useContext(SurfaceContext);
}

export const surfaceColors: Record<
  Surface,
  { primary: string; secondary: string; accent: string; icon: string; line: string }
> = {
  light: {
    primary: palette.ink,
    secondary: palette.mutedInk,
    accent: palette.signalText,
    icon: palette.signal,
    line: palette.lineLight,
  },
  dark: {
    primary: palette.white,
    secondary: palette.muted,
    accent: palette.signalOnDark,
    icon: palette.white,
    line: palette.lineDark,
  },
  signal: {
    primary: palette.white,
    secondary: palette.white,
    accent: palette.white,
    icon: palette.white,
    line: 'rgba(255,255,255,0.2)',
  },
  // Light-mode screen background (canvasLight): ink text, like the light cards.
  canvas: {
    primary: palette.ink,
    secondary: palette.mutedInk,
    accent: palette.signalText,
    icon: palette.ink,
    line: palette.lineLight,
  },
  canvasDark: {
    primary: palette.white,
    secondary: palette.muted,
    accent: palette.signalOnDark,
    icon: palette.white,
    line: palette.lineDark,
  },
};

/** Surfaces where light-on-dark controls are needed. */
export const isDarkSurface = (s: Surface): boolean =>
  s === 'dark' || s === 'canvasDark' || s === 'signal';
