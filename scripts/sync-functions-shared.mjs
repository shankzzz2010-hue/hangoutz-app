// Copies the pure TS from packages/shared into supabase/functions/_shared/kaki so edge
// functions (Deno) use the exact same zod schemas and scoring as the app. Run after editing
// packages/shared: pnpm functions:sync. CI fails if the copy is stale.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const from = path.join(root, 'packages/shared/src');
const to = path.join(root, 'supabase/functions/_shared/kaki');
const FILES = [
  'activities.ts',
  'guess.ts',
  'constants.ts',
  'context.ts',
  'discover.ts',
  'niches.ts',
  'explore.ts',
  'facilities.ts',
  'facilityPoints.ts',
  'geo.ts',
  'hours.ts',
  'placeHours.ts',
  'stay.ts',
  'interestList.ts',
  'interestPicks.ts',
  'interestTopics.ts',
  'interests.ts',
  'mrtStations.ts',
  'near.ts',
  'onemap.ts',
  'opportunities.ts',
  'photoMatch.ts',
  'placeKinds.ts',
  'planner.ts',
  'profanity.ts',
  'radar.ts',
  'random.ts',
  'samePlace.ts',
  'schemas.ts',
  'scores.ts',
  'scoring.ts',
  'trust.ts',
  'types.ts',
  'moods.ts',
  'wish.ts',
  'ask.ts',
  'outings.ts',
  'searchWords.ts',
  'generic.ts',
  'chains.ts',
];

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const f of FILES) {
  // The branch counts go in with the code, so a function never has a second file to find.
  const src = readFileSync(path.join(from, f), 'utf8').replace(
    "import COUNTS from './chains.json' with { type: 'json' };",
    () =>
      `const COUNTS = JSON.parse(\n  ${JSON.stringify(readFileSync(path.join(from, 'chains.json'), 'utf8').trim())},\n);`,
  );
  writeFileSync(
    path.join(to, f),
    `// GENERATED from packages/shared/src/${f} by scripts/sync-functions-shared.mjs. Do not edit.\n${src}`,
  );
}
// The AI planner folder (ADR-059): every module except tests and fixtures.
mkdirSync(path.join(to, 'aiplanner'), { recursive: true });
const planner = readdirSync(path.join(from, 'aiplanner')).filter(
  (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'fixtures.ts',
);
for (const f of planner) {
  const src = readFileSync(path.join(from, 'aiplanner', f), 'utf8');
  writeFileSync(
    path.join(to, 'aiplanner', f),
    `// GENERATED from packages/shared/src/aiplanner/${f} by scripts/sync-functions-shared.mjs. Do not edit.\n${src}`,
  );
}
console.log(`synced ${FILES.length + planner.length} files into supabase/functions/_shared/kaki`);
