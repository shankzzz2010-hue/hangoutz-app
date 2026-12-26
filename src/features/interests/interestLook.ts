import type { Interest } from '@kaki/shared';
import { Platform } from 'react-native';

import {
  Backpack,
  BookOpen,
  BriefcaseBusiness,
  Dumbbell,
  Gamepad2,
  HandHeart,
  Landmark,
  Music,
  Palette,
  ShoppingBag,
  Sparkles,
  Trees,
  Trophy,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from '@/components/icons';
import { publicStorage } from '@/features/explore/topicStyle';
import { supabaseConfig } from '@/lib/config';

type Look = { tint: [string, string]; icon: LucideIcon };

/** Colour and icon for a tile with no photo of its own, by the group the interest belongs to. */
const LOOKS: Record<string, Look> = {
  'Studying & learning': { tint: ['#C98A12', '#5E3E00'], icon: BookOpen },
  'Work & careers': { tint: ['#4A5568', '#1A202C'], icon: BriefcaseBusiness },
  'Food & drink': { tint: ['#2F6FD6', '#13305F'], icon: UtensilsCrossed },
  'Fitness & wellness': { tint: ['#1F9C92', '#0A4843'], icon: Dumbbell },
  Sports: { tint: ['#D9692A', '#6A2A08'], icon: Trophy },
  'Nature & outdoors': { tint: ['#5F9E2F', '#284A0D'], icon: Trees },
  'Water & adventure': { tint: ['#1B87B8', '#0B3A52'], icon: Waves },
  'Arts & crafts': { tint: ['#8A5BD6', '#3A1A72'], icon: Palette },
  'Music & shows': { tint: ['#1E8A57', '#0B3D26'], icon: Music },
  'Games & tech': { tint: ['#3BA35A', '#124A22'], icon: Gamepad2 },
  'Culture & exploring': { tint: ['#A8643A', '#4A2611'], icon: Landmark },
  'Style & beauty': { tint: ['#D1457A', '#5E1032'], icon: ShoppingBag },
  'People & community': { tint: ['#C9141E', '#5E070C'], icon: HandHeart },
};
const PLAIN: Look = { tint: ['#433F3A', '#1A1816'], icon: Backpack };
/** An interest someone typed themselves. */
export const OWN_LOOK: Look = { tint: ['#433F3A', '#1A1816'], icon: Sparkles };

export const interestLook = (i: Interest): Look => LOOKS[i.group] ?? PLAIN;

/**
 * The website serves these itself (scripts/fetch-interest-photos.sh puts them there at deploy time).
 * The demo serves all of them that way, because it never talks to the real database.
 */
const ON_SITE = new Set(['barre.jpg', 'pickleball.jpg', 'laser_tag.jpg']);

export const interestImage = (i: Interest): string | null =>
  !i.image
    ? null
    : Platform.OS === 'web' && (!supabaseConfig || ON_SITE.has(i.image))
      ? `/interest-images/${i.image}`
      : publicStorage
        ? `${publicStorage}/interest-images/${i.image}`
        : null;
