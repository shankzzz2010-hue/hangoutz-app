import type { OpportunityType } from '@kaki/shared';

import {
  BriefcaseBusiness,
  CalendarDays,
  GraduationCap,
  HandHeart,
  Lightbulb,
  MapPin,
  Presentation,
  Sparkles,
  Trophy,
  Users,
  type LucideIcon,
} from './icons';

/** One icon per listing type, used on cards, category tiles and map pins. */
export const TYPE_ICON: Record<OpportunityType, LucideIcon> = {
  event: CalendarDays,
  workshop: Presentation,
  volunteering: HandHeart,
  project: Lightbulb,
  programme: GraduationCap,
  competition: Trophy,
  internship: BriefcaseBusiness,
  community: Users,
  place: MapPin,
  opportunity: Sparkles,
};
