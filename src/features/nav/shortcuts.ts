import type { Href } from 'expo-router';

import {
  Bookmark,
  Building2,
  CalendarDays,
  CalendarPlus,
  Camera,
  Compass,
  FileText,
  Heart,
  MapPin,
  MessageCircle,
  Pencil,
  Dices,
  Search,
  Shield,
  Sparkles,
  UserPlus,
  WandSparkles,
  type LucideIcon,
} from '@/components/icons';

export type Shortcut = { label: string; icon: LucideIcon; to: Href };

/** What the red button opens: everything people make here. */
export const MAKE: readonly Shortcut[] = [
  { label: 'Give me a sidequest', icon: Dices, to: '/plan/sidequest' },
  { label: 'Describe your day', icon: WandSparkles, to: '/plan/ai' },
  { label: 'Surprise me', icon: Sparkles, to: '/surprise' },
  { label: 'Plan it myself', icon: CalendarPlus, to: '/plan/new' },
  { label: 'Post an event', icon: Pencil, to: '/listing/new' },
  { label: 'Add a place', icon: MapPin, to: '/find' },
  { label: 'Drafts', icon: FileText, to: '/plans/drafts' },
];

/** What holding a tab opens. The same things are on the page itself, for anyone who never holds. */
export const HOLD: Record<string, readonly Shortcut[]> = {
  home: [
    { label: 'Describe your day', icon: WandSparkles, to: '/plan/ai' },
    { label: 'Surprise me', icon: Sparkles, to: '/surprise' },
    { label: 'Notifications', icon: MessageCircle, to: '/notifications' },
  ],
  ideas: [
    { label: 'Search', icon: Search, to: { pathname: '/ideas', params: { go: 'search' } } },
    {
      label: 'Your friends like',
      icon: Heart,
      to: { pathname: '/ideas', params: { go: 'friends' } },
    },
    { label: 'Near you', icon: Compass, to: { pathname: '/ideas', params: { go: 'near' } } },
  ],
  plans: [
    { label: 'Drafts', icon: FileText, to: '/plans/drafts' },
    { label: 'Past plans', icon: CalendarDays, to: '/plans/past' },
    {
      label: 'Shared plans',
      icon: Building2,
      to: { pathname: '/plans', params: { tab: 'inspo' } },
    },
  ],
  community: [
    { label: 'Friends and requests', icon: UserPlus, to: '/friends' },
    { label: 'Notifications', icon: MessageCircle, to: '/notifications' },
  ],
  profile: [
    {
      label: 'Change your picture',
      icon: Camera,
      to: { pathname: '/profile', params: { go: 'picture' } },
    },
    { label: 'Saved', icon: Bookmark, to: '/saved' },
    { label: 'Privacy', icon: Shield, to: '/settings/privacy' },
  ],
};
