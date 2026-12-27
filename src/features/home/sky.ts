import { aiPlanner } from '@kaki/shared';

import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Sun,
  type LucideIcon,
} from '@/components/icons';

export const SKY: Record<aiPlanner.Sky, { icon: LucideIcon; label: string }> = {
  storm: { icon: CloudLightning, label: 'Storms' },
  rain: { icon: CloudRain, label: 'Rain' },
  cloud: { icon: Cloud, label: 'Cloudy' },
  part: { icon: CloudSun, label: 'Some sun' },
  sun: { icon: Sun, label: 'Fair' },
};
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Today", or the short name of the day. */
export const dayName = (date: string, today: string) =>
  date === today ? 'Today' : WEEKDAY[aiPlanner.weekday(date)]!;
