import { PLACE_KINDS } from '@kaki/shared';

// Jest runs in Node from the repo root; the app's tsconfig has no Node types, so type just
// the one call used here.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync(file: string, encoding: 'utf8'): string };

// The kinds list exists twice: in @kaki/shared and as rows the migration seeds. Keep them equal.
it('place kinds match the rows the migrations seed', () => {
  const sql = ['20261223000003_place_kinds_images', '20270104000001_cool_explore']
    .map((f) => fs.readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
    .join('\n');
  const rows = [...sql.matchAll(/\('([a-z_]+)', '([^']+)', '([a-z]+)', \d+\)/g)].map((m) => ({
    key: m[1],
    label: m[2],
    theme: m[3],
  }));
  expect(rows).toEqual(PLACE_KINDS.map(({ key, label, theme }) => ({ key, label, theme })));
});
