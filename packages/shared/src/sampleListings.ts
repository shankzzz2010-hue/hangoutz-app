/**
 * SAMPLE listings (spec v2 Phase 3: "seed the database with clearly labelled sample data").
 *
 * Every listing here is fictional: titled "SAMPLE · ...", run by a placeholder organiser whose
 * name starts with "Sample", never shown as verified, and its links point at example.org (a
 * domain reserved for examples), so nothing leads to a real form. They power demo mode and the
 * dev-only seed `supabase/seed/dev-sample-listings.sql` (built by `pnpm seed:listings`).
 *
 * Times are offsets from "now" in Singapore time, so the samples always look current and show
 * every freshness state: closing soon, opening later, happening now, completed, ongoing.
 */
import type {
  CategoryKey,
  CommitmentType,
  OpportunityType,
  PriceType,
  SourceType,
} from './opportunities.ts';

export type SampleTiming = {
  /** Days from today (Singapore) and the local hour the listing starts. */
  startDay?: number;
  startHour?: number;
  /** Length in hours, or days for multi-day listings. */
  hours?: number;
  days?: number;
  /** Registration deadline: days from today, at 11:59 PM Singapore time. */
  deadlineDay?: number;
  /** Registration opens: days from today, at 10:00 AM Singapore time. */
  opensDay?: number;
};

export type SampleListing = {
  id: string;
  slug: string;
  title: string;
  type: OpportunityType;
  category: CategoryKey;
  description: string;
  organiserName: string;
  sourceType: Extract<SourceType, 'admin' | 'community'>;
  locationName: string | null;
  area: string | null;
  nearestMrt: string | null;
  lat: number | null;
  lng: number | null;
  isOnline: boolean;
  timing: SampleTiming;
  priceType: PriceType | null;
  priceMin: number | null;
  priceMax: number | null;
  registrationUrl: string | null;
  minimumAge: number | null;
  maximumAge: number | null;
  eligibilityDescription: string | null;
  commitmentType: CommitmentType | null;
  commitmentDescription: string | null;
  requiredSkills: string[];
  /** Interest keys (see INTERESTS), so "For you" can match them. */
  tags: string[];
  /** Days since the team last checked it; null = never checked. */
  verifiedDaysAgo: number | null;
  status: 'published' | 'cancelled';
  /** Only for type 'project': what a project page shows (spec 2.3). */
  project?: SampleProject;
};

export type SampleProject = {
  mission: string;
  stage: 'idea' | 'starting' | 'running' | 'wrapping_up' | 'finished';
  howToApply: string | null;
  roles: {
    title: string;
    description: string | null;
    skills: string[];
    commitment: string | null;
    slots: number;
  }[];
  updates: { daysAgo: number; body: string }[];
};

const REG = (slug: string) => `https://example.org/sample-registration/${slug}`;
const id = (n: number) => `5a000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const SAMPLE_LISTINGS: readonly SampleListing[] = [
  {
    id: id(1),
    slug: 'sample-beach-clean-up',
    title: 'SAMPLE · Morning beach clean-up',
    type: 'volunteering',
    category: 'environment',
    description:
      'Two hours picking up litter along the shore, then sorting what we find so it can be recorded. Gloves, bags and water are provided. Wear shoes you do not mind getting sandy.',
    organiserName: 'Sample Shoreline Volunteers',
    sourceType: 'admin',
    locationName: 'Sample beach, carpark C',
    area: 'East Coast',
    nearestMrt: 'Marine Parade',
    lat: 1.3008,
    lng: 103.9122,
    isOnline: false,
    timing: { startDay: 4, startHour: 8, hours: 2, deadlineDay: 2 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('beach-clean-up'),
    minimumAge: 12,
    maximumAge: null,
    eligibilityDescription: 'Under 16s come with an adult.',
    commitmentType: 'one_off',
    commitmentDescription: 'One morning',
    requiredSkills: [],
    tags: ['volunteering', 'beach'],
    verifiedDaysAgo: 3,
    status: 'published',
  },
  {
    id: id(2),
    slug: 'sample-screen-printing',
    title: 'SAMPLE · Intro to screen printing',
    type: 'workshop',
    category: 'arts_culture',
    description:
      'Learn to burn a screen and print your own tote bag in one afternoon. All materials included; bring a design on paper or use one of ours.',
    organiserName: 'Sample Print Studio',
    sourceType: 'admin',
    locationName: 'Sample studio, level 2',
    area: 'Jalan Besar',
    nearestMrt: 'Jalan Besar',
    lat: 1.3052,
    lng: 103.8556,
    isOnline: false,
    timing: { startDay: 6, startHour: 14, hours: 3, deadlineDay: 1 },
    priceType: 'paid',
    priceMin: 35,
    priceMax: 35,
    registrationUrl: REG('screen-printing'),
    minimumAge: 13,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'one_off',
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['art', 'crafts'],
    verifiedDaysAgo: 10,
    status: 'published',
  },
  {
    id: id(3),
    slug: 'sample-youth-leadership',
    title: 'SAMPLE · Youth leadership programme',
    type: 'programme',
    category: 'career_skills',
    description:
      'A twelve-week programme of Saturday workshops on running projects, public speaking and working with communities, ending with a small project of your own.',
    organiserName: 'SAMPLE · National Youth Council',
    sourceType: 'admin',
    locationName: 'Sample community club',
    area: 'Toa Payoh',
    nearestMrt: 'Toa Payoh',
    lat: 1.3326,
    lng: 103.8474,
    isOnline: false,
    timing: { startDay: 40, startHour: 9, days: 84, deadlineDay: 12 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('youth-leadership'),
    minimumAge: 16,
    maximumAge: 25,
    eligibilityDescription: null,
    commitmentType: 'recurring',
    commitmentDescription: 'Saturday mornings for 12 weeks',
    requiredSkills: [],
    tags: ['volunteering', 'entrepreneurship'],
    verifiedDaysAgo: 120,
    status: 'published',
  },
  {
    id: id(4),
    slug: 'sample-weekend-tuition',
    title: 'SAMPLE · Weekend tuition for primary pupils',
    type: 'volunteering',
    category: 'education',
    description:
      'Help primary school pupils with English and maths in small groups. Lesson plans are provided and new tutors shadow an experienced one first.',
    organiserName: 'Sample Tutors Network',
    sourceType: 'community',
    locationName: 'Sample community club',
    area: 'Bukit Panjang',
    nearestMrt: 'Bukit Panjang',
    lat: 1.3786,
    lng: 103.7618,
    isOnline: false,
    timing: {},
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('weekend-tuition'),
    minimumAge: 16,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'ongoing',
    commitmentDescription: '2 hours a week, at least 3 months',
    requiredSkills: ['Patience', 'Primary school maths'],
    tags: ['volunteering', 'studying'],
    verifiedDaysAgo: null,
    status: 'published',
  },
  {
    id: id(5),
    slug: 'sample-quiet-study-corner',
    title: 'SAMPLE · Quiet study corner',
    type: 'place',
    category: 'study_spaces',
    description:
      'Rows of desks with power points by the windows, open late on weekdays. No booking needed; keep calls outside.',
    organiserName: 'Sample Library',
    sourceType: 'admin',
    locationName: 'Sample library, level 3',
    area: 'Jurong East',
    nearestMrt: 'Jurong East',
    lat: 1.3331,
    lng: 103.7424,
    isOnline: false,
    timing: {},
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: null,
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['studying', 'reading'],
    verifiedDaysAgo: 20,
    status: 'published',
  },
  {
    id: id(6),
    slug: 'sample-food-rescue',
    title: 'SAMPLE · Neighbourhood food-rescue project',
    type: 'project',
    category: 'social_impact',
    description:
      'We collect unsold bread and produce from market stalls at closing time and share it with families nearby. Looking for people to run collection rounds and to build a simple sign-up sheet.',
    organiserName: 'Sample Food Rescue Team',
    sourceType: 'community',
    locationName: 'Sample market',
    area: 'Tiong Bahru',
    nearestMrt: 'Tiong Bahru',
    lat: 1.2858,
    lng: 103.8325,
    isOnline: false,
    timing: {},
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('food-rescue'),
    minimumAge: 16,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'flexible',
    commitmentDescription: 'One evening round a fortnight',
    requiredSkills: ['Logistics', 'Spreadsheets'],
    tags: ['volunteering', 'cooking'],
    verifiedDaysAgo: null,
    status: 'published',
    project: {
      mission:
        'Good food should feed people, not bins. We want every stall on the street to have a pickup by the end of the year.',
      stage: 'running',
      howToApply: 'Tell us which evenings usually suit you and whether you can carry about 10 kg.',
      roles: [
        {
          title: 'Collection runner',
          description:
            'Pick up from three stalls at closing time and drop off at the sharing shelf.',
          skills: ['Reliable', 'Walking or cycling'],
          commitment: 'One evening every two weeks',
          slots: 6,
        },
        {
          title: 'Sign-up sheet builder',
          description:
            'Turn our paper rota into a simple shared sheet families and runners can use.',
          skills: ['Spreadsheets'],
          commitment: 'About 4 hours, once',
          slots: 1,
        },
      ],
      updates: [
        {
          daysAgo: 3,
          body: 'Two more stalls joined this week. We now need runners on Thursdays most.',
        },
        { daysAgo: 12, body: 'First month done: 46 bags of bread shared instead of thrown away.' },
      ],
    },
  },
  {
    id: id(7),
    slug: 'sample-hackathon',
    title: 'SAMPLE · Civic tech weekend hackathon',
    type: 'competition',
    category: 'tech_innovation',
    description:
      'Build something useful for your neighbourhood in 48 hours. Teams of up to four; beginners and designers very welcome. Mentors on site both days.',
    organiserName: 'Sample Makers Collective',
    sourceType: 'admin',
    locationName: 'Sample innovation hub',
    area: 'one-north',
    nearestMrt: 'one-north',
    lat: 1.2995,
    lng: 103.7874,
    isOnline: false,
    timing: { startDay: 25, startHour: 9, days: 2, deadlineDay: 18, opensDay: 3 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('hackathon'),
    minimumAge: 15,
    maximumAge: null,
    eligibilityDescription: 'Students and working adults; teams of up to four.',
    commitmentType: 'one_off',
    commitmentDescription: 'One weekend',
    requiredSkills: [],
    tags: ['coding', 'entrepreneurship'],
    verifiedDaysAgo: 2,
    status: 'published',
  },
  {
    id: id(8),
    slug: 'sample-design-internship',
    title: 'SAMPLE · Community design internship',
    type: 'internship',
    category: 'career_skills',
    description:
      'A ten-week paid internship designing posters, signs and simple websites for neighbourhood groups. Portfolio required.',
    organiserName: 'Sample Design Office',
    sourceType: 'admin',
    locationName: null,
    area: 'Bugis',
    nearestMrt: 'Bugis',
    lat: null,
    lng: null,
    isOnline: false,
    timing: { startDay: 60, startHour: 9, days: 70, deadlineDay: 9 },
    priceType: null,
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('design-internship'),
    minimumAge: 18,
    maximumAge: null,
    eligibilityDescription: 'Full-time students in design or a related course.',
    commitmentType: 'recurring',
    commitmentDescription: 'Full time for 10 weeks',
    requiredSkills: ['Figma', 'Typography'],
    tags: ['art'],
    verifiedDaysAgo: 30,
    status: 'published',
  },
  {
    id: id(9),
    slug: 'sample-board-games-night',
    title: 'SAMPLE · Neighbourhood board games night',
    type: 'event',
    category: 'games_hobbies',
    description:
      'Drop in to learn a new game or bring a favourite. Tables for beginners are run by volunteers who will teach you the rules.',
    organiserName: 'Sample Games Club',
    sourceType: 'community',
    locationName: 'Sample void deck',
    area: 'Clementi',
    nearestMrt: 'Clementi',
    lat: 1.3151,
    lng: 103.7652,
    isOnline: false,
    timing: { startDay: 0, startHour: 19, hours: 3 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: 'All ages welcome.',
    commitmentType: 'one_off',
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['board_games', 'chess'],
    verifiedDaysAgo: 1,
    status: 'published',
  },
  {
    id: id(10),
    slug: 'sample-run-club',
    title: 'SAMPLE · Easy-pace evening run club',
    type: 'community',
    category: 'sports_fitness',
    description:
      'A friendly 5 km loop every Wednesday evening at conversation pace. Nobody gets left behind; walkers welcome.',
    organiserName: 'Sample Run Club',
    sourceType: 'community',
    locationName: 'Sample park, main entrance',
    area: 'Bishan',
    nearestMrt: 'Bishan',
    lat: 1.3627,
    lng: 103.8462,
    isOnline: false,
    timing: {},
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'recurring',
    commitmentDescription: 'Wednesdays, 7:30 PM',
    requiredSkills: [],
    tags: ['running'],
    verifiedDaysAgo: 45,
    status: 'published',
  },
  {
    id: id(11),
    slug: 'sample-open-mic',
    title: 'SAMPLE · Poetry and music open mic',
    type: 'event',
    category: 'music_performance',
    description:
      'Five-minute slots for poems, songs and stories. Sign up at the door from 7 PM; listeners welcome too.',
    organiserName: 'Sample Open Mic Collective',
    sourceType: 'community',
    locationName: 'Sample arts centre, black box',
    area: 'Bras Basah',
    nearestMrt: 'Bras Basah',
    lat: 1.2967,
    lng: 103.8505,
    isOnline: false,
    timing: { startDay: 9, startHour: 19, hours: 3 },
    priceType: 'donation',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'one_off',
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['writing', 'live_music', 'playing_music'],
    verifiedDaysAgo: 5,
    status: 'published',
  },
  {
    id: id(12),
    slug: 'sample-coding-for-seniors',
    title: 'SAMPLE · Teach seniors to use their phones',
    type: 'volunteering',
    category: 'community',
    description:
      'Pair up with seniors to help with messaging, photos and staying safe from scams. A short briefing is given at the start of each session.',
    organiserName: 'SAMPLE · Youth Corps Singapore',
    sourceType: 'admin',
    locationName: 'Online and Sample senior centre',
    area: 'Ang Mo Kio',
    nearestMrt: 'Ang Mo Kio',
    lat: 1.3699,
    lng: 103.8496,
    isOnline: true,
    timing: { startDay: 13, startHour: 10, hours: 2, deadlineDay: 10 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: REG('digital-buddies'),
    minimumAge: 15,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'one_off',
    commitmentDescription: 'One morning',
    requiredSkills: [],
    tags: ['volunteering', 'languages'],
    verifiedDaysAgo: 8,
    status: 'published',
  },
  {
    id: id(13),
    slug: 'sample-heritage-walk',
    title: 'SAMPLE · Shophouse heritage walk',
    type: 'event',
    category: 'arts_culture',
    description:
      'A guided walk through old shophouse streets and the stories behind their facades. About 2 km on foot.',
    organiserName: 'Sample Heritage Walkers',
    sourceType: 'admin',
    locationName: 'Sample meeting point by the clock',
    area: 'Joo Chiat',
    nearestMrt: 'Eunos',
    lat: 1.3133,
    lng: 103.9019,
    isOnline: false,
    timing: { startDay: -3, startHour: 9, hours: 2 },
    priceType: 'paid',
    priceMin: 10,
    priceMax: 15,
    registrationUrl: REG('heritage-walk'),
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'one_off',
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['photography', 'museums', 'hidden_gems'],
    verifiedDaysAgo: 14,
    status: 'published',
  },
  {
    id: id(14),
    slug: 'sample-cancelled-picnic',
    title: 'SAMPLE · Community picnic in the park',
    type: 'event',
    category: 'community',
    description:
      'A bring-a-dish picnic for neighbours. Cancelled because of the weather forecast; a new date will be listed separately.',
    organiserName: 'Sample Residents Network',
    sourceType: 'community',
    locationName: 'Sample park lawn',
    area: 'Punggol',
    nearestMrt: 'Punggol',
    lat: 1.4052,
    lng: 103.9024,
    isOnline: false,
    timing: { startDay: 2, startHour: 17, hours: 3 },
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: null,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'one_off',
    commitmentDescription: null,
    requiredSkills: [],
    tags: ['picnics'],
    verifiedDaysAgo: 1,
    status: 'cancelled',
  },
  {
    id: id(15),
    slug: 'sample-heritage-zine',
    title: 'SAMPLE · Neighbourhood heritage zine',
    type: 'project',
    category: 'arts_culture',
    description:
      'A small team collecting stories from long-time residents and turning them into a printed zine for the void deck library. Interviews happen in person; writing and layout happen online.',
    organiserName: 'Sample Zine Collective',
    sourceType: 'community',
    locationName: null,
    area: null,
    nearestMrt: null,
    lat: null,
    lng: null,
    isOnline: true,
    timing: {},
    priceType: 'free',
    priceMin: null,
    priceMax: null,
    registrationUrl: null,
    minimumAge: 13,
    maximumAge: null,
    eligibilityDescription: null,
    commitmentType: 'recurring',
    commitmentDescription: 'A weekly online check-in, plus your own interviews',
    requiredSkills: ['Writing', 'Illustration', 'Layout'],
    tags: ['writing', 'art'],
    verifiedDaysAgo: null,
    status: 'published',
    project: {
      mission:
        'Keep the everyday stories of the estate before they are forgotten, told by the people who lived them.',
      stage: 'starting',
      howToApply: 'Say which role you want and share one thing you have made before, if you like.',
      roles: [
        {
          title: 'Interviewer',
          description: 'Record two conversations with residents and write them up.',
          skills: ['Listening', 'Writing'],
          commitment: 'About 2 hours a week for 6 weeks',
          slots: 4,
        },
        {
          title: 'Illustrator',
          description: 'Draw small spot illustrations for each story.',
          skills: ['Illustration'],
          commitment: 'Flexible, finished by week 8',
          slots: 2,
        },
        {
          title: 'Layout designer',
          description: null,
          skills: ['Layout', 'Print'],
          commitment: 'Weeks 8 to 10',
          slots: 1,
        },
      ],
      updates: [{ daysAgo: 5, body: 'We have our first five residents lined up for interviews.' }],
    },
  },
];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SG = 8 * HOUR;

/** Midnight today in Singapore, plus `days` days and `hour` hours, as epoch ms. */
export function sgDayAt(now: number, days: number, hour: number, minute = 0): number {
  const sgMidnight = Math.floor((now + SG) / DAY) * DAY - SG;
  return sgMidnight + days * DAY + hour * HOUR + minute * 60_000;
}

/** Concrete ISO times for a sample's offsets. */
export function sampleTimes(t: SampleTiming, now: number) {
  const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
  const start = t.startDay === undefined ? null : sgDayAt(now, t.startDay, t.startHour ?? 10);
  const end =
    start === null ? null : t.days ? start + t.days * DAY : t.hours ? start + t.hours * HOUR : null;
  return {
    startsAt: iso(start),
    endsAt: iso(end),
    registrationDeadline: iso(
      t.deadlineDay === undefined ? null : sgDayAt(now, t.deadlineDay, 23, 59),
    ),
    registrationOpensAt: iso(t.opensDay === undefined ? null : sgDayAt(now, t.opensDay, 10)),
  };
}
