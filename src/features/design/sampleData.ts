import type {
  FriendSummary,
  OpportunitySummary,
  OrganisationCardData,
  PlaceSummary,
  ProjectSummary,
} from '@kaki/shared';

/** Abstract generated placeholders (not real venues): see assets/images/placeholders/README.md */
export const photos = {
  hawker: require('../../../assets/images/placeholders/hawker.jpg') as number,
  cafe: require('../../../assets/images/placeholders/cafe.jpg') as number,
  street: require('../../../assets/images/placeholders/street.jpg') as number,
  park: require('../../../assets/images/placeholders/park.jpg') as number,
};

/** Design showcase only. Names are prefixed SAMPLE so nothing reads as a verified venue. */
export const samplePlaces: PlaceSummary[] = [
  {
    id: 'p1',
    name: 'SAMPLE · Kopi Corner',
    category: 'cafe',
    area: 'Clementi',
    nearestMrtCode: 'EW23',
    nearestMrtName: 'Clementi',
    walkMinutes: 4,
    priceBand: 1,
    tags: ['under_10', 'rainy_day'],
  },
  {
    id: 'p2',
    name: 'SAMPLE · Night Hawker',
    category: 'hawker',
    area: 'Jurong East',
    nearestMrtCode: 'EW24',
    nearestMrtName: 'Jurong East',
    walkMinutes: 6,
    priceBand: 1,
    tags: ['supper', 'hawker', 'hidden_gem'],
  },
  {
    id: 'p3',
    name: 'SAMPLE · Lakeside Loop',
    category: 'outdoor',
    area: 'Jurong West',
    nearestMrtCode: 'EW26',
    nearestMrtName: 'Lakeside',
    walkMinutes: 9,
    priceBand: 0,
    tags: ['free'],
  },
];

export const sampleFriends: FriendSummary[] = [
  { id: 'f1', displayName: 'Aisha Rahman' },
  { id: 'f2', displayName: 'Ben Tan' },
  { id: 'f3', displayName: 'Chloe Lim' },
  { id: 'f4', displayName: 'Dev Nair' },
];

/**
 * Showcase-only listings (spec v2 section 13.3). Every one is labelled SAMPLE and its organiser
 * is a placeholder: never a real organisation, and never shown outside the design route.
 */
export function sampleListings(now: number): {
  event: OpportunitySummary;
  programme: OpportunitySummary;
  volunteering: OpportunitySummary;
  place: OpportunitySummary;
  project: ProjectSummary;
  org: OrganisationCardData;
} {
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
  const base: OpportunitySummary = {
    id: 's-event',
    type: 'event',
    status: 'published',
    title: 'SAMPLE · Intro to screen printing',
    category: 'Art & design',
    organiserName: 'Sample Studio',
    sourceType: 'organiser',
    organiserVerified: true,
    startsAt: at(72),
    endsAt: at(75),
    registrationOpensAt: null,
    registrationDeadline: at(30),
    verifiedAt: at(-48),
    locationName: 'Sample community club',
    area: 'Clementi',
    nearestMrt: 'Clementi',
    priceType: 'paid',
    priceMin: 15,
    priceMax: 15,
    minimumAge: 13,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentDescription: null,
    imageUrl: null,
    imageCredit: null,
    imageSourceUrl: null,
  };
  return {
    event: base,
    programme: {
      ...base,
      id: 's-programme',
      type: 'programme',
      title: 'SAMPLE · Youth leadership programme',
      category: 'Leadership',
      organiserName: 'Sample Youth Council',
      sourceType: 'admin',
      organiserVerified: false,
      startsAt: at(24 * 40),
      endsAt: at(24 * 120),
      registrationDeadline: at(24 * 12),
      priceType: 'free',
      priceMin: null,
      priceMax: null,
      minimumAge: 16,
      maximumAge: 25,
      verifiedAt: at(-24 * 120),
      commitmentDescription: '3 months, Saturday mornings',
    },
    volunteering: {
      ...base,
      id: 's-volunteer',
      type: 'volunteering',
      title: 'SAMPLE · Weekend tuition for primary pupils',
      category: 'Education',
      organiserName: 'Sample Tutors Network',
      sourceType: 'community',
      organiserVerified: false,
      startsAt: null,
      endsAt: null,
      registrationDeadline: null,
      priceType: 'free',
      priceMin: null,
      priceMax: null,
      minimumAge: 16,
      commitmentDescription: '2 hours a week, at least 3 months',
    },
    place: {
      ...base,
      id: 's-place',
      type: 'place',
      title: 'SAMPLE · Quiet study corner',
      category: 'Study space',
      organiserName: 'Sample Library',
      sourceType: 'admin',
      organiserVerified: false,
      startsAt: null,
      endsAt: null,
      registrationDeadline: null,
      priceType: 'free',
      priceMin: null,
      priceMax: null,
      minimumAge: null,
      locationName: 'Sample library, level 3',
      area: 'Jurong East',
      nearestMrt: 'Jurong East',
    },
    project: {
      ...base,
      id: 's-project',
      type: 'project',
      title: 'SAMPLE · Neighbourhood food-rescue drive',
      category: 'Environment',
      organiserName: 'Sample student team',
      sourceType: 'community',
      organiserVerified: false,
      startsAt: null,
      endsAt: null,
      registrationDeadline: null,
      priceType: null,
      mission: 'Collect unsold bread from bakeries each evening and share it with nearby families.',
      roles: [
        { title: 'Logistics lead', openings: 1 },
        { title: 'Volunteer driver', openings: 3 },
        { title: 'Designer', openings: null },
      ],
      skills: ['Planning', 'Driving licence', 'Canva'],
      recruiting: true,
      commitmentDescription: 'About 3 hours a week until March',
    },
    org: {
      id: 's-org',
      name: 'Sample Youth Council',
      kind: 'Youth organisation',
      verified: false,
      area: 'Islandwide',
      openCount: 4,
    },
  };
}
