import { LinearGradient, type LinearGradientProps } from 'expo-linear-gradient';

/** `#RRGGBB` or `rgb(a)` as numbers. */
export function rgba(c: string): [number, number, number, number] {
  if (c === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{6})$/i.exec(c)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as never;
  const n = (c.match(/[\d.]+/g) ?? []).map(Number);
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1];
}

const STEPS = 14;

/** Stops that start and end slowly (a smoothstep), so no band shows where a fade begins or ends. */
export function easedStops(from: string, to: string, start = 0, end = 1) {
  const a = rgba(from);
  const b = rgba(to);
  // Fading out of nothing keeps the colour it fades to, or it passes through grey.
  if (a[3] === 0) a.splice(0, 3, b[0], b[1], b[2]);
  if (b[3] === 0) b.splice(0, 3, a[0], a[1], a[2]);
  const colors: string[] = [];
  const locations: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const e = t * t * (3 - 2 * t);
    const mix = (k: number) => a[k]! + (b[k]! - a[k]!) * e;
    colors.push(
      `rgba(${Math.round(mix(0))},${Math.round(mix(1))},${Math.round(mix(2))},${mix(3).toFixed(3)})`,
    );
    locations.push(start + (end - start) * t);
  }
  return { colors, locations };
}

type Props = Omit<LinearGradientProps, 'colors' | 'locations' | 'start' | 'end'> & {
  from: string;
  to: string;
  /** Where along the way it starts and ends, 0 to 1. Top to bottom unless `direction` says otherwise. */
  startAt?: number;
  endAt?: number;
  direction?: { start: { x: number; y: number }; end: { x: number; y: number } };
};

/** Every fade in the app goes through this one, so they all ease the same way. */
export function EasedGradient({ from, to, startAt = 0, endAt = 1, direction, ...rest }: Props) {
  const { colors, locations } = easedStops(from, to, startAt, endAt);
  return (
    <LinearGradient
      {...rest}
      {...direction}
      colors={colors as unknown as LinearGradientProps['colors']}
      locations={locations as unknown as LinearGradientProps['locations']}
    />
  );
}
