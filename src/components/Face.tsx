import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { parseFace } from './face';

export const SKIN = ['#FBE0CC', '#F3C9A5', '#E5AE82', '#D0935F', '#B07443', '#8C5630', '#673D22', '#472A19']; // prettier-ignore
export const HAIR = ['#17130F', '#3A2517', '#6B4226', '#A9713A', '#E0B565', '#B5391F', '#8F8A85', '#EDEAE4', '#2B6CB0', '#C2418F']; // prettier-ignore
export const TOP = ['#DC0A2B', '#1F5FE0', '#00875A', '#F2A900', '#7A2BD0', '#131211', '#FFFFFF', '#F07FA3', '#0B7F78', '#8A5A2B']; // prettier-ignore
export const BACK = ['#FFD9C2', '#FFE79A', '#CDEBC5', '#BFE3F2', '#D9CFF7', '#F9C9DA', '#E9E6DF', '#2A2724', '#FF8A5C', '#7FD1C2']; // prettier-ignore

/** Hair in front of the face, and what hangs behind it. Everything is drawn on a 100 by 100 card. */
const STYLES: readonly { back?: string; front?: string; wrap?: boolean }[] = [
  // Short, parted to the side
  { front: 'M29 44c-3-20 8-29 22-29 15 0 24 10 21 29-3-7-5-11-8-14-9 3-20 2-27-2-4 4-6 9-8 16z' },
  // Buzz cut
  { front: 'M30 40c0-15 9-23 20-23s20 8 20 23c-5-9-12-12-20-12s-15 3-20 12z' },
  // Fringe
  { front: 'M29 47c-4-22 8-32 21-32s25 10 21 32c-1-4-2-7-3-10H32c-1 3-2 6-3 10z' },
  // Curly on top
  { front: 'M30 41c-6-4-4-12 2-13-1-7 6-11 11-8 4-6 12-6 15-1 6-2 12 3 10 9 6 2 7 9 2 13-3-6-6-9-9-10-6 3-16 3-22 0-4 2-7 5-9 10z' }, // prettier-ignore
  // Bob
  {
    back: 'M27 66c-4-14-5-51 23-51s27 37 23 51z',
    front: 'M30 44c-2-19 8-27 20-27s22 8 20 27c-4-4-7-9-8-14-8 5-19 7-26 5-3 3-5 6-6 9z',
  },
  // Long and straight
  {
    back: 'M25 88c-2-24-5-73 25-73s27 49 25 73z',
    front: 'M30 46c-3-21 8-29 20-29s23 8 20 29c-3-9-10-15-20-18-10 3-17 9-20 18z',
  },
  // Long and wavy
  {
    back: 'M24 86c-6-6 1-10-2-17-4-8 2-11 1-20-1-22 11-34 27-34s28 12 27 34c-1 9 5 12 1 20-3 7 4 11-2 17-8 4-18 0-26 0s-18 4-26 0z', // prettier-ignore
    front: 'M30 45c-2-20 8-28 20-28s22 8 20 28c-2-8-6-12-10-15-7 4-15 4-21 2-4 3-7 7-9 13z',
  },
  // Bun on top
  {
    front:
      'M50 2a9 9 0 0 1 7 14c10 3 15 13 13 28-3-8-9-14-20-14s-17 6-20 14c-2-15 3-25 13-28a9 9 0 0 1 7-14z', // prettier-ignore
  },
  // Ponytail over the shoulder
  {
    back: 'M66 26c16 2 20 22 14 40-2 8-8 12-12 12 5-14 2-34-6-44z',
    front: 'M30 44c-3-19 8-27 20-27s23 8 20 27c-4-9-10-14-18-15-9 2-18 7-22 15z',
  },
  // Big round afro
  { back: 'M50 6c22 0 32 16 30 34-1 14-10 22-30 22S21 54 20 40C18 22 28 6 50 6z', front: 'M32 38c2-9 9-14 18-14s16 5 18 14c-4-4-10-6-18-6s-14 2-18 6z' }, // prettier-ignore
  // Tudung
  {
    wrap: true,
    back: 'M50 10c-20 0-28 16-27 36 1 18-3 30-7 40h68c-4-10-8-22-7-40 1-20-7-36-27-36z',
  },
  // Turban
  { front: 'M27 38c-3-18 9-29 23-29s26 11 23 29c-5-4-13-6-23-6s-18 2-23 6zM30 34c10-8 18-14 22-24M70 34c-8-10-14-14-20-16' }, // prettier-ignore
  // Two buns
  {
    front:
      'M31 10a8 8 0 0 1 10 9q9-4 18 0a8 8 0 0 1 14-7c4 5 1 11-3 13 3 5 3 12 1 19-3-9-10-15-21-15s-18 6-21 15c-2-7-2-14 1-19-5-3-6-12 1-15z', // prettier-ignore
  },
  // No hair
  {},
];

const INK = '#1C1714';

function Eyes({ kind }: { kind: number }) {
  const line = { stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const, fill: 'none' };
  switch (kind) {
    case 1:
      return <Path {...line} d="M38 47q4-5 8 0M54 47q4-5 8 0" />;
    case 2:
      return <Path {...line} d="M38 46q4 4 8 0M54 46q4 4 8 0" />;
    case 3:
      return (
        <>
          <Circle cx={42} cy={46} r={3} fill={INK} />
          <Path {...line} d="M54 46h8" />
        </>
      );
    case 4:
      return (
        <>
          <Circle cx={42} cy={46} r={4.6} fill="#FFFFFF" />
          <Circle cx={58} cy={46} r={4.6} fill="#FFFFFF" />
          <Circle cx={43} cy={46.5} r={2.6} fill={INK} />
          <Circle cx={59} cy={46.5} r={2.6} fill={INK} />
        </>
      );
    case 5:
      return (
        <>
          <Ellipse cx={42} cy={46} rx={2.6} ry={3.6} fill={INK} />
          <Ellipse cx={58} cy={46} rx={2.6} ry={3.6} fill={INK} />
          <Path {...line} strokeWidth={1.8} d="M38 43l-3-2M62 43l3-2M39 41l-2-3M61 41l2-3" />
        </>
      );
    case 6:
      return <Path {...line} d="M38 46h8M54 46h8" />;
    default:
      return (
        <>
          <Circle cx={42} cy={46} r={3} fill={INK} />
          <Circle cx={58} cy={46} r={3} fill={INK} />
        </>
      );
  }
}

function Mouth({ kind }: { kind: number }) {
  const line = { stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const, fill: 'none' };
  switch (kind) {
    case 1:
      return (
        <>
          <Path d="M41 57h18q-1 10-9 10t-9-10z" fill="#7A1420" />
          <Path d="M43 57h14v3H43z" fill="#FFFFFF" />
        </>
      );
    case 2:
      return <Path {...line} d="M45 60h10" />;
    case 3:
      return <Path {...line} d="M44 60q7 4 13-2" />;
    case 4:
      return <Ellipse cx={50} cy={61} rx={3.4} ry={4.2} fill="#7A1420" />;
    case 5:
      return (
        <>
          <Path {...line} d="M42 58q8 7 16 0" />
          <Path d="M49 62h7v4a3.5 3.5 0 0 1-7 0z" fill="#E8637A" />
        </>
      );
    case 6:
      return <Path d="M43 60q3.5-4 7-1.5 3.5-2.5 7 1.5-7 7-14 0z" fill="#B8313F" />;
    default:
      return <Path {...line} d="M42 58q8 8 16 0" />;
  }
}

function Extra({ kind, hair }: { kind: number; hair: string }) {
  const rim = { stroke: INK, strokeWidth: 2.2, fill: 'rgba(255,255,255,0.18)' };
  switch (kind) {
    case 1:
      return (
        <>
          <Circle {...rim} cx={41} cy={46} r={7.4} />
          <Circle {...rim} cx={59} cy={46} r={7.4} />
          <Path d="M48.5 45q1.5-1.5 3 0" stroke={INK} strokeWidth={2.2} fill="none" />
        </>
      );
    case 2:
      return (
        <>
          <Rect {...rim} x={33} y={40.5} width={15} height={11} rx={3} />
          <Rect {...rim} x={52} y={40.5} width={15} height={11} rx={3} />
          <Path d="M48 44h4" stroke={INK} strokeWidth={2.2} />
        </>
      );
    case 3:
      return <Path d="M32 41h36q1 11-7 11-7 0-9-7h-4q-2 7-9 7-8 0-7-11z" fill={INK} />;
    case 4:
      return (
        <>
          <Path d="M27 46C25 24 36 14 50 14s25 10 23 32" stroke={INK} strokeWidth={4} fill="none" />
          <Rect x={23} y={42} width={9} height={15} rx={4.5} fill="#DC0A2B" />
          <Rect x={68} y={42} width={9} height={15} rx={4.5} fill="#DC0A2B" />
        </>
      );
    case 5:
      return (
        <G fill="#9A5A33" opacity={0.55}>
          <Circle cx={36} cy={53} r={1.2} />
          <Circle cx={40} cy={55} r={1.2} />
          <Circle cx={38} cy={51} r={1} />
          <Circle cx={64} cy={53} r={1.2} />
          <Circle cx={60} cy={55} r={1.2} />
          <Circle cx={62} cy={51} r={1} />
        </G>
      );
    case 6:
      return (
        <Path
          d="M31 50c0 18 8 25 19 25s19-7 19-25c-3 6-6 6-10 5-5-3-13-3-18 0-4 1-7 1-10-5zm13 10h12q-1 5-6 5t-6-5z" // prettier-ignore
          fill={hair}
          fillRule="evenodd"
        />
      );
    case 7:
      return (
        <>
          <Path d="M27 33c0-14 10-22 23-22s23 8 23 22z" fill="#1F5FE0" />
          <Path d="M48 33h34q2 5-4 5H48z" fill="#143F98" />
        </>
      );
    case 8:
      return (
        <G fill="#F2A900">
          <Circle cx={30.5} cy={57} r={2.6} />
          <Circle cx={69.5} cy={57} r={2.6} />
        </G>
      );
    default:
      return null;
  }
}

/** The person behind the numbers. Drawn flat and bold so it still reads at 20 pixels. */
export const Face = memo(function Face({ code }: { code: string }) {
  const f = parseFace(code);
  const skin = SKIN[f.skin]!;
  const hair = HAIR[f.hairColour]!;
  const style = STYLES[f.hair]!;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden>
      <Rect width={100} height={100} fill={BACK[f.back]} />
      {style.back ? <Path d={style.back} fill={hair} /> : null}
      <Path d="M14 104c2-20 16-27 36-27s34 7 36 27z" fill={TOP[f.top]} />
      {style.wrap ? null : (
        <>
          <Path d="M42 66h16v13q-8 7-16 0z" fill={skin} />
          <Path d="M42 70q8 6 16 0v4q-8 5-16 0z" fill="#000000" opacity={0.12} />
          <Circle cx={30.5} cy={49} r={4.5} fill={skin} />
          <Circle cx={69.5} cy={49} r={4.5} fill={skin} />
        </>
      )}
      <Path d="M31 42c0-14 8-22 19-22s19 8 19 22c0 18-7 31-19 31S31 60 31 42z" fill={skin} />
      <Path
        d="M50 48q-3 6 1 6"
        stroke="#000000"
        strokeOpacity={0.28}
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />{' '}
      {/* prettier-ignore */}
      <Mouth kind={f.mouth} />
      {f.extra === 6 ? <Extra kind={6} hair={hair} /> : null}
      {style.wrap ? (
        <Path
          d="M50 12c-18 0-25 13-24 32 1 17 7 27 11 31q13 9 26 0c4-4 10-14 11-31 1-19-6-32-24-32zm0 13c10 0 16 7 16 19 0 16-6 28-16 28S34 60 34 44c0-12 6-19 16-19z" // prettier-ignore
          fill={hair}
          fillRule="evenodd"
        />
      ) : style.front ? (
        <Path d={style.front} fill={hair} />
      ) : null}
      <Eyes kind={f.eyes} />
      {f.extra !== 6 ? <Extra kind={f.extra} hair={hair} /> : null}
    </Svg>
  );
});
