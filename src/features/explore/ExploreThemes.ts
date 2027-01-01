/** The themed rows on Explore (founder, 2027-01-01), each a few activities taking turns. `topics`: a
 * thrift shop with a bakery in it is not "Food". */
export const THEMES = [
  { key: 'culture', label: 'Culture & heritage', topics: ['arts_culture', 'community'], doing: ['heritage', 'museums', 'architecture', 'kampong_gelam', 'chinatown', 'little_india', 'katong', 'civic', 'worship', 'galleries'] },
  { key: 'students', label: 'Students', topics: ['education', 'arts_culture', 'community', 'food'], doing: ['studying', 'reading', 'talks', 'science', 'careers', 'book_clubs', 'board_games'] },
  { key: 'fun', label: 'Fun', topics: ['games_hobbies', 'sports_fitness', 'music_performance', 'outdoors'], doing: ['arcades', 'escape_rooms', 'karaoke', 'trampolines', 'thrills', 'bowling', 'racing', 'vr', 'theme_parks', 'laser_tag', 'mini_golf', 'targets'] },
  { key: 'food', label: 'Food', topics: ['food'], doing: ['hawker', 'desserts', 'cafes', 'markets', 'eating_out', 'supper', 'brunch', 'bakeries', 'tea', 'cat_cafes'] },
  { key: 'sports', label: 'Sports & fitness', topics: ['sports_fitness', 'outdoors'], doing: ['climbing', 'running', 'swimming', 'badminton', 'basketball', 'football', 'skating', 'watersports', 'boxing', 'yoga', 'gym', 'cycling'] },
  { key: 'photos', label: 'Photography spots', topics: ['arts_culture', 'outdoors', 'community'], doing: ['sunset', 'murals', 'architecture', 'gardens', 'beach', 'kampong_gelam', 'katong', 'islands'] },
] as const; // prettier-ignore
export type ThemeKey = (typeof THEMES)[number]['key'];
export const themeOf = (key: string) => THEMES.find((t) => t.key === key);
/** Of the theme itself, by its own topic or the niche it proves. */
export const inTheme = (t: { topics: readonly string[] }, c: { topic: string | null; niche?: { topic: string } | null }) => t.topics.includes(c.niche?.topic ?? c.topic ?? ''); // prettier-ignore
