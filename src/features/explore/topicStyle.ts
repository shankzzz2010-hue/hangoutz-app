import type { CategoryKey, Weather } from '@kaki/shared';

import {
  BookOpen,
  Dumbbell,
  Gamepad2,
  HandHeart,
  Leaf,
  Music,
  Palette,
  Snowflake,
  Sun,
  Trees,
  Umbrella,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from '@/components/icons';
import { supabaseConfig } from '@/lib/config';

/** Bright colour and icon per topic, for the posters and for cards that have no real photo. */
export const TOPIC_LOOK: Record<string, { tint: [string, string]; icon: LucideIcon }> = {
  music_performance: { tint: ['#00875A', '#004D33'], icon: Music },
  food: { tint: ['#1F5FE0', '#0D3185'], icon: UtensilsCrossed },
  sports_fitness: { tint: ['#C94A0A', '#752800'], icon: Dumbbell },
  games_hobbies: { tint: ['#7A2BD0', '#40107A'], icon: Gamepad2 },
  arts_culture: { tint: ['#C2185B', '#6E0830'], icon: Palette },
  community: { tint: ['#C9141E', '#6E070C'], icon: Users },
  outdoors: { tint: ['#3E7D12', '#1F4506'], icon: Trees },
  environment: { tint: ['#0B7F78', '#044A45'], icon: Leaf },
  education: { tint: ['#A35A00', '#5E3200'], icon: BookOpen },
  social_impact: { tint: ['#A6266E', '#5E0E3B'], icon: HandHeart },
};
export const NEUTRAL_LOOK = { tint: ['#433F3A', '#1A1816'] as [string, string], icon: Users };

export function topicLook(topic: CategoryKey | string | null | undefined) {
  return (topic && TOPIC_LOOK[topic]) || NEUTRAL_LOOK;
}

export const WEATHER_ICON: Record<Weather, LucideIcon> = {
  indoor: Snowflake,
  sheltered: Umbrella,
  outdoor: Sun,
};

// Demo content only when there is no Supabase project, so live builds leave it out (see
// src/lib/backend/index.ts for why the variables are tested here).
const demoStorage =
  process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
    ? ''
    : (require('@/lib/backend/demoContent.json') as { storageUrl: string }).storageUrl;
/** Where our own public pictures live. */
export const publicStorage = supabaseConfig
  ? `${supabaseConfig.url}/storage/v1/object/public`
  : demoStorage;
