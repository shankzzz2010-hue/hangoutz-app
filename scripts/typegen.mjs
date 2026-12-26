// Regenerates .expo/types/router.d.ts (typed routes) without starting Metro. `expo start`
// does the same while running; this is for CI and the typecheck script.
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(root, 'package.json'));
const cliRoutes = require.resolve('@expo/cli/build/src/start/server/type-generation/routes.js', {
  paths: [path.dirname(require.resolve('expo/package.json'))],
});
const { setupTypedRoutes } = require(cliRoutes);
await setupTypedRoutes({
  projectRoot: root,
  routerDirectory: path.join(root, 'app'),
  typesDirectory: path.join(root, '.expo/types'),
  plugin: {},
});
console.log('typed routes regenerated');
