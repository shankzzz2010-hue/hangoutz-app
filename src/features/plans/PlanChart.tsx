import { LiveBadge, StepChart } from '@/components';
import type { PlanTimeline } from '@/lib/backend';

import { chartNow, stepSeries, windowReadout } from './chart';
import { formatDay, formatTime } from './time';

/** The live "who's in" chart: starts at 0 when the plan is made, one straight step per yes. */
export function PlanChart({
  plan,
  now: clock,
  label = 'Who’s in',
}: {
  plan: Pick<PlanTimeline, 'createdAt' | 'voteDeadline' | 'status'> & {
    yesTimes: readonly string[];
  };
  now: number;
  label?: string;
}) {
  const yes = plan.yesTimes;
  const now = chartNow(yes, clock);
  const s = stepSeries(yes, plan.createdAt, plan.voteDeadline, now);
  const end = plan.voteDeadline
    ? new Date(plan.voteDeadline)
    : new Date(Date.parse(plan.createdAt) + 86_400_000);
  const live = plan.status === 'voting' && end.getTime() > now;
  const stamp = (d: Date) => `${formatDay(d)} ${formatTime(d)}`;
  return (
    <StepChart
      points={s.points}
      nowX={s.nowX}
      label={label}
      readout={windowReadout(s.total, plan.voteDeadline, now)}
      startLabel={stamp(new Date(plan.createdAt))}
      endLabel={`Closes ${stamp(end)}`}
      accessory={live ? <LiveBadge glowing /> : undefined}
    />
  );
}
