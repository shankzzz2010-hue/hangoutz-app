/**
 * Every kind of venue in the open data, so the map can ask the database for all of one sort across
 * Singapore. Run after the open data changes: `npx tsx scripts/build-open-kinds.mts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import * as aiPlanner from '../packages/shared/src/aiplanner/index.ts';

const file = JSON.parse(
  readFileSync('public/open-places.json', 'utf8'),
) as aiPlanner.OpenPlacesFile;
const kinds = [...new Set(aiPlanner.rowsFromFile(file).flatMap((r) => r.kinds))].sort();
writeFileSync('src/features/explore/openKinds.json', `${JSON.stringify(kinds)}\n`);
console.warn(kinds.length, 'kinds');
