/**
 * Feature switches. Spec v2 (section 4.2) left native chat out of v1; on 2026-12-09 the founder
 * asked for group chats in the People tab, so group chats are on. One-to-one messages stay built
 * but off (ADR-027, ADR-045). Turning a switch on is a product decision for the founder.
 */
export const FEATURES = {
  /** Chats for a group's members (groups are made from friends). */
  groupChats: true,
  /**
   * One-to-one messages between accepted friends. Switched on by the founder's master overhaul
   * brief (2026-12-18, ADR-054); the database already allows DMs only between friends.
   */
  directMessages: true,
  /**
   * Show the fake `is_sample` community events in the Explore strip. Development only: set
   * EXPO_PUBLIC_SHOW_SAMPLE_EVENTS=1. Never on in a production build.
   */
  sampleCommunityEvents: process.env.EXPO_PUBLIC_SHOW_SAMPLE_EVENTS === '1',
  /**
   * Projects and organisations are hidden from navigation by the master overhaul (2026-12-18).
   * Their data, pages and direct links still work; only the entry points are switched off.
   */
  projects: false,
  /**
   * Our stock photos of places and events (paths under commons/). 'exact' since 2026-12-26 (ADR-075):
   * only a photo of that very place or event, each one its own. The ones standing in for dozens of
   * places stay off (ADR-071). Nothing was deleted: 'all' brings every one back, 'off' hides them.
   */
  stockPhotos: 'exact' as 'off' | 'exact' | 'all',
  organisations: false,
} as const;
