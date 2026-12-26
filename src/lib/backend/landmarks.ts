import type { LocationHit } from './types';

/**
 * Well-known public Singapore landmarks, malls and parks for demo mode's location search (the
 * real app asks OneMap). Names and approximate coordinates are public facts, not copied content.
 */
export const LANDMARKS: readonly LocationHit[] = [
  { name: 'Jurong Point', address: '1 Jurong West Central 2', lat: 1.3398, lng: 103.7066 },
  { name: 'JEM', address: '50 Jurong Gateway Road', lat: 1.3331, lng: 103.7432 },
  { name: 'Westgate', address: '3 Gateway Drive', lat: 1.3343, lng: 103.7424 },
  { name: 'IMM', address: '2 Jurong East Street 21', lat: 1.3346, lng: 103.7468 },
  { name: 'Clementi Mall', address: '3155 Commonwealth Avenue West', lat: 1.3149, lng: 103.7643 },
  { name: 'The Star Vista', address: '1 Vista Exchange Green', lat: 1.3068, lng: 103.7884 },
  { name: 'Jurong Lake Gardens', address: 'Yuan Ching Road', lat: 1.3405, lng: 103.729 },
  {
    name: 'Science Centre Singapore',
    address: '15 Science Centre Road',
    lat: 1.3331,
    lng: 103.7357,
  },
  { name: 'Snow City', address: '21 Jurong Town Hall Road', lat: 1.3336, lng: 103.7375 },
  { name: 'West Coast Park', address: 'West Coast Ferry Road', lat: 1.2959, lng: 103.7632 },
  { name: 'Kent Ridge Park', address: 'Vigilante Drive', lat: 1.2843, lng: 103.7906 },
  { name: 'Bukit Timah Nature Reserve', address: '177 Hindhede Drive', lat: 1.3504, lng: 103.7764 },
  {
    name: 'Bukit Batok Nature Park',
    address: 'Bukit Batok East Avenue 6',
    lat: 1.3498,
    lng: 103.7642,
  },
  { name: 'NUS University Town', address: '2 College Avenue West', lat: 1.3046, lng: 103.7727 },
  {
    name: 'NTU (Nanyang Technological University)',
    address: '50 Nanyang Avenue',
    lat: 1.3483,
    lng: 103.6831,
  },
  { name: 'Singapore Polytechnic', address: '500 Dover Road', lat: 1.3099, lng: 103.7775 },
  { name: 'Ngee Ann Polytechnic', address: '535 Clementi Road', lat: 1.3324, lng: 103.7745 },
  { name: 'Haw Par Villa', address: '262 Pasir Panjang Road', lat: 1.2834, lng: 103.782 },
  { name: 'Labrador Nature Reserve', address: 'Labrador Villa Road', lat: 1.2668, lng: 103.8023 },
  { name: 'VivoCity', address: '1 HarbourFront Walk', lat: 1.2644, lng: 103.8222 },
  { name: 'Sentosa (Siloso Beach)', address: 'Siloso Beach Walk', lat: 1.2536, lng: 103.8098 },
  { name: 'Gardens by the Bay', address: '18 Marina Gardens Drive', lat: 1.2816, lng: 103.8636 },
  { name: 'Marina Bay Sands', address: '10 Bayfront Avenue', lat: 1.2834, lng: 103.8607 },
  { name: 'Esplanade', address: '1 Esplanade Drive', lat: 1.2899, lng: 103.8555 },
  { name: 'National Gallery Singapore', address: '1 St Andrew’s Road', lat: 1.2903, lng: 103.8515 },
  { name: 'Bugis Junction', address: '200 Victoria Street', lat: 1.2993, lng: 103.8555 },
  { name: 'Orchard Road (ION Orchard)', address: '2 Orchard Turn', lat: 1.304, lng: 103.8318 },
  { name: 'Haji Lane', address: 'Haji Lane', lat: 1.3007, lng: 103.8588 },
  { name: 'Chinatown Complex', address: '335 Smith Street', lat: 1.2823, lng: 103.8431 },
  { name: 'Lau Pa Sat', address: '18 Raffles Quay', lat: 1.2806, lng: 103.8504 },
  { name: 'Tiong Bahru Market', address: '30 Seng Poh Road', lat: 1.2851, lng: 103.8323 },
  { name: 'East Coast Park', address: 'East Coast Park Service Road', lat: 1.3008, lng: 103.9122 },
  { name: 'Changi Airport Jewel', address: '78 Airport Boulevard', lat: 1.3602, lng: 103.9898 },
  { name: 'Tampines Mall', address: '4 Tampines Central 5', lat: 1.3526, lng: 103.9447 },
  { name: 'Punggol Waterway Park', address: 'Sentul Crescent', lat: 1.4105, lng: 103.9063 },
  { name: 'Causeway Point', address: '1 Woodlands Square', lat: 1.4361, lng: 103.786 },
  { name: 'Singapore Zoo', address: '80 Mandai Lake Road', lat: 1.4043, lng: 103.793 },
  { name: 'MacRitchie Reservoir', address: 'Lornie Road', lat: 1.3418, lng: 103.8335 },
  {
    name: 'Bishan-Ang Mo Kio Park',
    address: '1384 Ang Mo Kio Avenue 1',
    lat: 1.3634,
    lng: 103.8434,
  },
  { name: 'Kallang Wave Mall', address: '1 Stadium Place', lat: 1.3029, lng: 103.8752 },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');

/** Prefix, then word-start, then substring matches. */
export function searchLandmarks(query: string, limit = 8): LocationHit[] {
  const q = norm(query).trim();
  if (q.length < 2) return [];
  const rank = (l: LocationHit) => {
    const n = norm(l.name);
    if (n.startsWith(q)) return 0;
    if (n.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    if (n.includes(q) || norm(l.address).includes(q)) return 2;
    return 9;
  };
  return LANDMARKS.map((l) => [rank(l), l] as const)
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, l]) => l);
}
