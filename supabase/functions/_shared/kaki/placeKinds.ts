// GENERATED from packages/shared/src/placeKinds.ts by scripts/sync-functions-shared.mjs. Do not edit.
/**
 * The structured kind of every place (ADR-052). One kind per place, each in one broad theme.
 * Mutual interests match on these: two friends who saved different climbing gyms share the kind
 * `climbing`; two who saved a park and a beach share the theme `nature`.
 *
 * Keep in step with the `place_kinds` rows in migration 20261223000003 (a test checks this).
 */
export const PLACE_THEMES = [
  'food',
  'nature',
  'heritage',
  'active',
  'play',
  'spaces',
  'make',
  'shopping',
] as const;
export type PlaceTheme = (typeof PLACE_THEMES)[number];

export const PLACE_THEME_LABELS: Record<PlaceTheme, string> = {
  food: 'Food',
  nature: 'Parks & nature',
  heritage: 'Heritage & museums',
  active: 'Sport & active',
  play: 'Games & play',
  spaces: 'Free spaces',
  make: 'Workshops & making',
  shopping: 'Malls & markets',
};

export const PLACE_KINDS = [
  { key: 'hawker', label: 'Hawker centres', theme: 'food' },
  { key: 'cafe', label: 'Cafes & bakeries', theme: 'food' },
  { key: 'restaurant', label: 'Restaurants', theme: 'food' },
  { key: 'dessert', label: 'Desserts', theme: 'food' },
  { key: 'bar', label: 'Bars', theme: 'food' },
  { key: 'reserve', label: 'Reserves & trails', theme: 'nature' },
  { key: 'coast', label: 'Beaches & islands', theme: 'nature' },
  { key: 'garden', label: 'Gardens', theme: 'nature' },
  { key: 'allotment', label: 'Allotment gardens', theme: 'nature' },
  { key: 'therapeutic', label: 'Therapeutic gardens', theme: 'nature' },
  { key: 'playground', label: 'Nature playgrounds', theme: 'nature' },
  { key: 'park', label: 'Parks', theme: 'nature' },
  { key: 'museum', label: 'Museums & galleries', theme: 'heritage' },
  { key: 'historic', label: 'Historic sites', theme: 'heritage' },
  { key: 'worship', label: 'Places of worship', theme: 'heritage' },
  { key: 'pool', label: 'Pools', theme: 'active' },
  { key: 'climbing', label: 'Climbing', theme: 'active' },
  { key: 'court', label: 'Courts & sport halls', theme: 'active' },
  { key: 'stadium', label: 'Stadiums & sport centres', theme: 'active' },
  { key: 'fitness', label: 'Fitness corners', theme: 'active' },
  { key: 'golf', label: 'Golf', theme: 'active' },
  { key: 'water_sports', label: 'Water sports', theme: 'active' },
  { key: 'attraction', label: 'Big attractions', theme: 'play' },
  { key: 'escape_room', label: 'Escape rooms', theme: 'play' },
  { key: 'arcade', label: 'Arcades, bowling & rides', theme: 'play' },
  { key: 'vr', label: 'VR', theme: 'play' },
  { key: 'cinema', label: 'Cinemas & comedy', theme: 'play' },
  { key: 'kids_play', label: 'Kids’ play spaces', theme: 'play' },
  { key: 'casino', label: 'Casinos (21+)', theme: 'play' },
  { key: 'library', label: 'Libraries', theme: 'spaces' },
  { key: 'study', label: 'Study spots', theme: 'spaces' },
  { key: 'community_space', label: 'Public & third spaces', theme: 'spaces' },
  { key: 'workshop', label: 'Workshops & studios', theme: 'make' },
  { key: 'mall', label: 'Malls & markets', theme: 'shopping' },
  { key: 'landmark', label: 'Landmarks & neighbourhoods', theme: 'heritage' },
  { key: 'gym', label: 'Gyms & studios', theme: 'active' },
] as const satisfies readonly { key: string; label: string; theme: PlaceTheme }[];

export type PlaceKind = (typeof PLACE_KINDS)[number]['key'];

export const PLACE_KIND_BY_KEY: ReadonlyMap<string, (typeof PLACE_KINDS)[number]> = new Map(
  PLACE_KINDS.map((k) => [k.key, k]),
);

export function isPlaceKind(v: unknown): v is PlaceKind {
  return typeof v === 'string' && PLACE_KIND_BY_KEY.has(v);
}

export function themeOfKind(kind: string | null | undefined): PlaceTheme | null {
  return (kind && PLACE_KIND_BY_KEY.get(kind)?.theme) || null;
}

type KindInput = { name: string; description: string; category: string; tags: readonly string[] };

/**
 * Suggests a kind from what a place's record already says (name, category, description, tags).
 * Used once to classify the catalogue (reviewed in data/curated/place-kinds.tsv) and as the
 * starting value in the admin editor. Never the source of truth: the stored `places.kind` is.
 * Order matters: the first rule that matches wins.
 */
export function suggestKind(p: KindInput): PlaceKind | null {
  const name = p.name.toLowerCase();
  // What it is near says nothing about what it is: a skate park near a VR arcade is a skate park.
  const desc = p.description.toLowerCase().replace(/\b(near|beside|next to|opposite)\b[^.]*/g, '');
  const all = `${name} ${desc} ${p.tags.join(' ')}`;
  const n = (re: RegExp) => re.test(name);
  const a = (re: RegExp) => re.test(all);
  if (
    p.category === 'hawker' ||
    n(/hawker|food centre|food center|market & food|kopitiam|lau pa sat|food street/)
  )
    return 'hawker';
  if (n(/casino/)) return 'casino';
  if (n(/allotment garden/)) return 'allotment';
  if (n(/therapeutic garden|wellness garden/)) return 'therapeutic';
  if (n(/playgarden|play ?grove|playwoods|playground|forest ramble/)) return 'playground';
  if (n(/fitness corner|outdoor gym/)) return 'fitness';
  if (
    n(
      /\bzoo\b|safari|aquarium|waterpark|water park|cable car|singapore flyer|science centre|universal studios|theme park|river wonders|bird paradise/,
    )
  )
    return 'attraction';
  if (a(/escape room|puzzle game/)) return 'escape_room';
  if (a(/virtual reality|\bvr\b/)) return 'vr';
  if (a(/arcade|bowling|billiard|darts|karting|luge|trapeze/)) return 'arcade';
  if (a(/cinema|comedy club/)) return 'cinema';
  if (a(/climb|boulder/)) return 'climbing';
  if (n(/swim|aquatic|pool/)) return 'pool';
  if (n(/golf/)) return 'golf';
  if (a(/kayak|canoe|sailing|paddle|wakeboard|water ?sports/)) return 'water_sports';
  if (n(/stadium|sport centre|sports centre|sport park|sports hub|arena|activesg/))
    return 'stadium';
  if (n(/sport hall|sports hall|tennis|squash|badminton|futsal/)) return 'court';
  if (p.category === 'sport') return 'stadium';
  if (n(/librar/)) return 'library';
  if (a(/\bstudy\b|co-?working/)) return 'study';
  if (p.category === 'museum' || n(/museum|gallery|heritage centre|heritage center/))
    return 'museum';
  if (n(/\b(temple|mosque|church|cathedral|gurdwara|synagogue|masjid)\b/)) return 'worship';
  if (a(/historic site|national monument|memorial|\bfort\b|war\b|supreme court|state courts/))
    return 'historic';
  if (p.category === 'cafe' || n(/cafe|café|bakery|coffee/)) return 'cafe';
  if (
    n(/\bbar\b|pub|brewery|speakeasy/) ||
    a(/cocktail/) ||
    /^bar\b/.test(desc) ||
    p.category === 'bar'
  )
    return 'bar';
  if (p.category === 'dessert') return 'dessert';
  if (p.category === 'restaurant') return 'restaurant';
  if (p.category === 'workshop' || a(/pottery|art jam|workshop|studio|craft/)) return 'workshop';
  if (!n(/park$/) && (p.category === 'shopping' || n(/mall|plaza|market|bazaar|shopping/)))
    return 'mall';
  if (n(/nature reserve|reservoir|trail|boardwalk|mangrove|wetland|hill\b|forest/))
    return 'reserve';
  if (n(/beach|island|pulau|coast|sentosa/)) return 'coast';
  if (n(/garden|gardens/)) return 'garden';
  if (n(/park|connector|green/) || p.category === 'outdoor') return 'park';
  if (a(/community|youth|third space|public space|hangout|void deck|rooftop/))
    return 'community_space';
  if (a(/kids|children|play/)) return 'kids_play';
  if (a(/heritage|historic|landmark|street|quay|chinatown|little india|kampong glam/))
    return 'landmark';
  return null;
}
