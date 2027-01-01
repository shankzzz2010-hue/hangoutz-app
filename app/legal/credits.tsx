import { interestCatalogue } from '@kaki/shared';

import { LegalScreen, type LegalSection } from '@/features/legal/LegalScreen';

const SECTIONS: LegalSection[] = [
  {
    heading: 'Places in “Let’s plan your day”',
    body: [
      '© Overture Maps Foundation (overturemaps.org), release 2026-12-16.0, under the Community Data License Agreement, Permissive, version 2.0 (cdla.dev/permissive-2-0).',
      'Some of those records come from Foursquare Open Source Places: Copyright 2024 Foursquare Labs, Inc., under the Apache License, Version 2.0 (apache.org/licenses/LICENSE-2.0). We changed them: we kept Singapore only, removed phone numbers, closed and doubtful listings, and grouped the kinds.',
    ],
  },
  {
    heading: 'Maps, routes and addresses',
    body: [
      'Map tiles, addresses and journeys: OneMap, © Singapore Land Authority. Map viewer: Leaflet.',
      'Planning areas: Urban Redevelopment Authority, Master Plan 2019. Weather: National Environment Agency. Both from data.gov.sg under the Singapore Open Data Licence.',
      'Some place photos: Wikimedia Commons, each under the licence and author shown with it.',
      'Film times: listed on Showfind (showfind.app). Confirm them on the cinema’s own site.',
    ],
  },
  {
    heading: 'Toilets, showers, water points and the like',
    body: [
      'Park facilities: National Parks Board, from data.gov.sg under the Singapore Open Data Licence, read 26 December 2026.',
      'Showers, running tracks, and more toilets and water points: © OpenStreetMap contributors, under the Open Database Licence (openstreetmap.org/copyright), read the same day. We kept public ones only and thinned them. Check before you count on one.',
    ],
  },
  {
    heading: 'Opening hours',
    body: [
      '© OpenStreetMap contributors, under the Open Database Licence (openstreetmap.org/copyright), read 1 January 2027. We matched them to our places; the result is at hangoutz.pages.dev/open-hours.json, under the same licence.',
      'Park connectors, with a pin every 600 m along each: © OpenStreetMap contributors, under the same licence, read the same day.',
      'Some come from the place’s own website, and each place says which. Hours shown as from Google Maps are asked for when you open the page and are not kept.',
    ],
  },
  {
    heading: 'Community Clubs',
    body: ["People's Association, from data.gov.sg under the Singapore Open Data Licence."],
  },
  {
    heading: 'Photos',
    body: [
      'Every photo from Wikimedia Commons names its photographer and licence on its own page. A photo someone added in the app says “Added by” and their username.',
    ],
  },
];

export default function Credits() {
  const tiles: LegalSection = {
    heading: 'Photos on the interest tiles',
    body: ['Cropped to a square and made smaller. Tap one to see the original and its licence.'],
    links: interestCatalogue().flatMap((i) =>
      i.image && i.credit && i.source ? [{ label: `${i.label}: ${i.credit}`, url: i.source }] : [],
    ),
  };
  return (
    <LegalScreen
      title="Credits"
      updated="25 December 2026"
      sections={tiles.links?.length ? [...SECTIONS, tiles] : SECTIONS}
    />
  );
}
