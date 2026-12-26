// GENERATED from packages/shared/src/aiplanner/forecast.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * Singapore's official forecast (NEA, through data.gov.sg: free, no key). The four-day outlook
 * covers the next days and the 24-hour forecast covers today. Later dates have none: say nothing.
 */
import { sgDateOf } from './time.ts';
import type { Plan } from './types.ts';

const BASE = 'https://api-open.data.gov.sg/v2/real-time/api';
export const FORECAST_SOURCE = 'https://www.weather.gov.sg/weather-forecast-4dayoutlook/';

type Outlook = {
  data?: {
    records?: Array<{
      forecasts?: Array<{ timestamp?: string; forecast?: { text?: string; summary?: string } }>;
      general?: { validPeriod?: { start?: string }; forecast?: { text?: string } };
    }>;
  };
};

export const isWet = (text: string) => /rain|shower|thunder/i.test(text);

export async function officialForecast(
  date: string,
  now: Date,
  fetchFn: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<NonNullable<Plan['forecast']> | null> {
  const days = (Date.parse(date) - Date.parse(sgDateOf(now))) / 86_400_000;
  if (!(days >= 0 && days <= 4)) return null;
  const read = async (path: string) => {
    const r = await fetchFn(`${BASE}/${path}`, { signal: AbortSignal.timeout(4000) }).catch(
      () => null,
    );
    if (!r?.ok) return undefined;
    return ((await r.json().catch(() => null)) as Outlook | null)?.data?.records?.[0];
  };
  let text: string | undefined;
  if (days === 0) text = (await read('twenty-four-hr-forecast'))?.general?.forecast?.text;
  else {
    const day = (await read('four-day-outlook'))?.forecasts?.find((f) =>
      f.timestamp?.startsWith(date),
    );
    text = day?.forecast?.summary || day?.forecast?.text;
  }
  if (!text) return null;
  return {
    text: text.slice(0, 120),
    wet: isWet(text),
    sourceUrl: FORECAST_SOURCE,
    fetchedAt: now.toISOString(),
  };
}

/** What the sky does, as one of five pictures. */
export type Sky = 'storm' | 'rain' | 'cloud' | 'part' | 'sun';
export type DayPart = { name: 'Morning' | 'Afternoon' | 'Night'; sky: Sky; text: string };
export type DayWeather = {
  date: string;
  text: string;
  sky: Sky;
  wet: boolean;
  low: number | null;
  high: number | null;
  /** Today only: what is left of it, in order. */
  parts: DayPart[];
};

export function skyOf(text: string): Sky {
  if (/thunder/i.test(text)) return 'storm';
  if (/rain|shower|drizzle/i.test(text)) return 'rain';
  if (/partly|fair/i.test(text) && /cloud|partly/i.test(text)) return 'part';
  if (/fair|sunny|warm|clear/i.test(text)) return 'sun';
  return 'cloud';
}

type Temp = { low?: number; high?: number };
type WeekRecord = {
  forecasts?: Array<{
    timestamp?: string;
    temperature?: Temp;
    forecast?: { text?: string; summary?: string };
  }>;
  general?: { temperature?: Temp; forecast?: { text?: string } };
  periods?: Array<{
    timePeriod?: { start?: string; end?: string };
    regions?: Record<string, { text?: string }>;
  }>;
};

/** The wettest wording among the five regions, because a plan can be in any of them. */
function worst(regions: Record<string, { text?: string }> | undefined): string {
  const order: Sky[] = ['storm', 'rain', 'cloud', 'part', 'sun'];
  const said = Object.values(regions ?? {})
    .map((r) => r.text ?? '')
    .filter(Boolean);
  return said.sort((a, b) => order.indexOf(skyOf(a)) - order.indexOf(skyOf(b)))[0] ?? '';
}

/** Today (by part of the day) and the next four days, or whatever of that the service has. */
export async function weekForecast(
  now: Date,
  fetchFn: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<DayWeather[]> {
  const read = async (path: string) => {
    const r = await fetchFn(`${BASE}/${path}`, { signal: AbortSignal.timeout(6000) }).catch(
      () => null,
    );
    if (!r?.ok) return null;
    const body = (await r.json().catch(() => null)) as { data?: { records?: WeekRecord[] } } | null;
    return body?.data?.records?.[0] ?? null;
  };
  const [day, week] = await Promise.all([
    read('twenty-four-hr-forecast'),
    read('four-day-outlook'),
  ]);
  const today = sgDateOf(now);
  const out: DayWeather[] = [];
  const said = day?.general?.forecast?.text;
  if (said) {
    const parts = (day.periods ?? [])
      .filter((p) => Date.parse(p.timePeriod?.end ?? '') > now.getTime())
      .map((p): DayPart | null => {
        const text = worst(p.regions);
        const hour = new Date(Date.parse(p.timePeriod?.start ?? '') + 8 * 3_600_000).getUTCHours();
        if (!text || Number.isNaN(hour)) return null;
        return {
          name: hour >= 18 || hour < 6 ? 'Night' : hour >= 12 ? 'Afternoon' : 'Morning',
          sky: skyOf(text),
          text,
        };
      })
      .filter((p): p is DayPart => !!p)
      // After midnight comes tomorrow's morning: one of each is enough for today.
      .filter((p, i, all) => all.findIndex((x) => x.name === p.name) === i);
    out.push({
      date: today,
      text: said,
      sky: skyOf(said),
      wet: isWet(said),
      low: day.general?.temperature?.low ?? null,
      high: day.general?.temperature?.high ?? null,
      parts,
    });
  }
  for (const f of week?.forecasts ?? []) {
    const date = f.timestamp?.slice(0, 10) ?? '';
    const text = f.forecast?.summary || f.forecast?.text;
    if (!text || date <= today) continue;
    out.push({
      date,
      text: text.slice(0, 120),
      sky: skyOf(text),
      wet: isWet(text),
      low: f.temperature?.low ?? null,
      high: f.temperature?.high ?? null,
      parts: [],
    });
  }
  return out.slice(0, 5);
}
