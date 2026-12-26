import { CATEGORIES } from '@kaki/shared';

// Jest runs in Node from the repo root; the app's tsconfig has no Node types, so type just
// the one call used here.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };

// The database seeds opportunity_categories; the app labels them from @kaki/shared. Keep in step.
it('shared categories match the ones the database migration seeds', () => {
  const sql = fs.readFileSync('supabase/migrations/20261211000001_opportunities.sql', 'utf8');
  const seeded = [...sql.matchAll(/\('([a-z_]+)', '([^']+)', \d+\)/g)].map((m) => ({
    key: m[1],
    label: m[2],
  }));
  expect(seeded).toEqual(CATEGORIES.map((c) => ({ key: c.key, label: c.label })));
});
