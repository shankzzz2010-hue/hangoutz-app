import type { CategoryKey } from '@kaki/shared';
import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';

/**
 * Our own marker-pen scribbles over the topic posters, drawn for a 168 by 220 poster. Decoration
 * only: they sit in the upper half and never cross the words.
 */
const INK: Partial<Record<CategoryKey, readonly string[]>> = {
  music_performance: [
    'M22 62v-30l26-7v30M22 62a7 5 0 1 1-1-6M48 55a7 5 0 1 1-1-6',
    'M120 26q9 7 0 15t0 15M134 20q12 11 0 22t0 22',
    'M126 104l5-11 5 11 11 3-9 7 1 12-9-7-10 5 3-12-8-8z',
  ],
  food: [
    'M24 24v16q0 8 8 8t8-8V24M32 24v44',
    'M116 40q28-22 40 6M112 46h48q-2 24-24 24t-24-24z',
    'M126 24q-5-6 0-11M137 24q-5-6 0-11M148 24q-5-6 0-11',
  ],
  sports_fitness: [
    'M42 24a18 18 0 1 0 1 0M24 42h36M42 24q-13 18 0 36M43 24q13 18 0 36',
    'M112 30l14 8M108 44l17 1M116 60l13-8',
    'M140 92l-12 20h14l-10 20',
  ],
  games_hobbies: [
    'M20 34l22-10 20 12-22 11zM20 34v24l20 12V47M62 36v23L40 70M31 47v1M50 52v1M50 61v1',
    'M118 28h30v30h-30zM126 36v1M140 36v1M133 43v1M126 50v1M140 50v1',
    'M126 100q10-14 20 0t-10 20q-20-6-10-20z',
  ],
  arts_culture: [
    'M22 60q4-10 12-8l26-30q6-3 6 4L38 55q0 10-16 5z',
    'M112 52q10-34 22-8t22-12',
    'M112 66q14 8 40-4',
    'M130 98a12 12 0 1 0 1 0M150 116a5 5 0 1 0 1 0',
  ],
  community: [
    'M34 26a8 8 0 1 0 1 0M20 62q0-16 14-16t14 16M58 32a7 7 0 1 0 1 0M54 48q18-4 18 14',
    'M134 48q-20-14-12-25 7-7 12 3 6-10 13-2 6 11-13 24z',
    'M120 100l6 8M138 94v10M156 100l-6 8',
  ],
  outdoors: [
    'M14 66l22-36 12 18 8-10 18 28zM30 40l6 5 5-6',
    'M136 24a13 13 0 1 0 1 0M136 12v6M136 56v6M112 37h6M156 37h6M119 20l4 4M150 50l4 4M154 20l-4 4M123 50l-4 4',
    'M118 104q8-9 16 0 8-9 16 0',
  ],
  environment: [
    'M24 66q-6-36 34-42 4 38-30 38M24 66q10-20 24-30',
    'M130 58V34M130 44q-14 2-16-12 15-2 16 12zM130 38q0-14 16-14 0 14-16 14z',
    'M118 104q10 10 20 0t20 0',
  ],
  education: [
    'M40 32q-12-8-22-3v32q10-5 22 3 12-8 22-3V29q-10-5-22 3zM40 32v32',
    'M126 50q-12-10-2-22 14-10 22 4 4 10-6 18v6h-14zM128 62h10',
    'M112 24l4 5M156 24l-4 5M134 8v6',
  ],
  social_impact: [
    'M42 62Q12 42 22 28q10-10 20 4 10-14 20-4 10 14-20 34z',
    'M112 46q8-12 18-4l14 8q8 2 4 8l-12 2M112 46v18l22 10 24-18q-2-8-10-4',
    'M130 100v14M123 107h14',
  ],
};

export const Doodle = memo(function Doodle({
  topic,
  wide = false,
}: {
  topic: CategoryKey | string;
  wide?: boolean;
}) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={wide ? '0 4 168 70' : '0 0 168 220'}
      preserveAspectRatio={wide ? 'xMidYMid slice' : 'xMidYMin meet'}
      aria-hidden
    >
      {(INK[topic as CategoryKey] ?? INK.arts_culture ?? []).map((d) => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
});
