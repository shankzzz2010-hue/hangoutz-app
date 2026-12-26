import type { PlaceCategory } from '@kaki/shared';
import {
  Coffee,
  Dumbbell,
  IceCreamCone,
  Landmark,
  MapPin,
  Palette,
  ShoppingBag,
  Ticket,
  Trees,
  Utensils,
  UtensilsCrossed,
  type LucideIcon,
} from '@/components/icons';

export const CATEGORY_ICON: Record<PlaceCategory, LucideIcon> = {
  cafe: Coffee,
  hawker: UtensilsCrossed,
  restaurant: Utensils,
  dessert: IceCreamCone,
  workshop: Palette,
  outdoor: Trees,
  museum: Landmark,
  sport: Dumbbell,
  shopping: ShoppingBag,
  event: Ticket,
  other: MapPin,
};

export const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  cafe: 'Cafe',
  hawker: 'Hawker',
  restaurant: 'Restaurant',
  dessert: 'Dessert',
  workshop: 'Workshop',
  outdoor: 'Outdoor',
  museum: 'Museum',
  sport: 'Sport',
  shopping: 'Shopping',
  event: 'Event',
  other: 'Place',
};

/** The same colours the Explore cards use for each topic, so a place looks the same everywhere. */
const FOOD: [string, string] = ['#2F6FD6', '#13305F'];
const ARTS: [string, string] = ['#8A5BD6', '#3A1A72'];
const PLAIN: [string, string] = ['#433F3A', '#1A1816'];
export const CATEGORY_TINT: Record<PlaceCategory, [string, string]> = {
  cafe: ['#8A5A2B', '#3B220C'],
  hawker: FOOD,
  restaurant: FOOD,
  dessert: ['#D1457A', '#5E1032'],
  workshop: ARTS,
  outdoor: ['#5F9E2F', '#284A0D'],
  museum: ARTS,
  sport: ['#D9692A', '#6A2A08'],
  shopping: ['#1F9C92', '#0A4843'],
  event: ['#C9141E', '#5E070C'],
  other: PLAIN,
};
