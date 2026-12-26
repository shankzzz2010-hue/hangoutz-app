// Writes packages/shared/src/niches.ts as SQL, so the database and the app sort venues the same way.
//   node --experimental-strip-types scripts/build-niches-sql.mts > /tmp/niches.sql
// Put the result in a new migration whenever the table changes; niches.test.ts fails until you do.
import { nicheSql } from '../packages/shared/src/niches.ts';

console.log(nicheSql());
