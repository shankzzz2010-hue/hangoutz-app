/**
 * Design tokens: spec section 5. Red is the ONLY accent colour.
 *
 * Spec name -> token key: `ink-2` -> `ink2`, `signal-deep` -> `signalDeep`, etc.
 * Three accessibility tokens were added after a WCAG contrast audit
 * (see docs/decisions.md ADR-004 and src/theme/contrast.test.ts):
 *   signalText   - red TEXT under 18px on light surfaces (raw `signal` is 4.24:1 on paper)
 *   signalOnDark - red TEXT under 18px on dark surfaces (raw `signal` is 3.91:1 on ink)
 *   successOnLight - "locked" ticks on light surfaces (icons only)
 *   successText  - green TEXT on light surfaces (successOnLight is 3.5:1 on paper-2)
 *
 * ADR-077: every grey is one warm temperature, like the paper, and the greens lean to the same side.
 * Cool greys on a warm page looked borrowed. The contrast test still decides.
 */
export const palette = {
  ink: '#131211',
  ink2: '#1E1C1A',
  ink3: '#2A2724',
  /** Blush (founder, 2026-12-31, ADR-099): light mode is pink paper, never grey. */
  paper: '#FFF4F4',
  paper2: '#FCE1E3',
  white: '#FFFFFF',
  canvas: '#6F6C68',
  /** Light-mode screen background (behind cards). */
  canvasLight: '#FFF0F0',
  /** Where the light page's sky ends, and the circle behind an icon. */
  blush: '#FCE4E5',
  blushDeep: '#FBD0D3',
  /** A solid card on the pink page. */
  petal: '#FFFAFA',
  canvasDark: '#000000',
  signal: '#DC0A2B',
  signalDeep: '#9E0A1E',
  signalGlow: 'rgba(220,10,43,0.55)',
  signalText: '#BF0A25',
  signalOnDark: '#FF5A61',
  muted: '#9C9690',
  mutedInk: '#67585B',
  lineDark: 'rgba(255,248,240,0.10)',
  lineLight: 'rgba(158,10,30,0.13)',
  /**
   * Rings around friends' plans: red for a friend, purplish red for a close friend (ADR-077).
   * Decoration only; the words say it too.
   */
  ringFriend: '#FF5A3C',
  ringClose: '#7A1FA2',
  ringCloseMid: '#D6186F',
  /**
   * Gold is for one thing: why a place is worth a look (founder, 2026-12-26, ADR-079). `gold` is
   * for edges and icons, never small text.
   */
  gold: '#B8862B',
  goldText: '#6E4C08',
  goldSoft: '#FAF0D7',
  goldOnDark: '#F0C766',
  goldDeep: '#2E2611',
  /** A hint of violet: the planner's own mark, a corner of light, the profile ring (ADR-082). */
  violet: '#8B5CF6',
  violetDeep: '#4C2A93',
  success: '#58B26E',
  successOnLight: '#3D8250',
  successText: '#2C6338',
  /** Photo legibility scrim: bottom of the transparent -> black gradient. */
  scrim: 'rgba(0,0,0,0.65)',
  transparent: 'transparent',
} as const;

export type PaletteKey = keyof typeof palette;

export const radius = {
  card: 20,
  sm: 10,
  pill: 999,
} as const;

/** Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 56. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 56,
} as const;

export const layout = {
  screenPadding: space.lg,
  bentoGap: space.sm,
  /** Minimum touch target (Apple HIG 44pt). */
  minTouch: 44,
} as const;

/** Red glow: only for live/active elements on dark. */
export const glow = {
  shadowColor: palette.signal,
  shadowOpacity: 0.5,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 0 },
  elevation: 12,
} as const;

export const motion = {
  pressScale: 0.97,
  pressMs: 120,
  enterOffset: 8,
  enterMs: 320,
  staggerMs: 40,
  toastMs: 2500,
  spring: { damping: 18, stiffness: 180, mass: 0.9 },
} as const;
