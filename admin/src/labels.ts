import type { PlaceCategory } from '@kaki/shared';

export const CATEGORY_LABELS_PLAIN: Record<PlaceCategory, string> = {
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
  other: 'Other',
};

export const PRICE_LABELS = ['Free', 'Under $10', '$10–20', '$20–40', '$40+'] as const;

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/^sample\s*·\s*/, 'sample ')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
