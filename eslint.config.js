// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: [
      'dist/*',
      'coverage/*',
      'packages/*/dist/*',
      'supabase/functions/*',
      '.expo/*',
      'src/features/map/leafletSource.ts',
      'marketing/*',
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      // The lucide barrel bundles every icon (+3 MB on web). Use src/components/icons.ts.
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'lucide-react-native',
              message:
                "Import icons from '@/components/icons' (the barrel bundles all 1,600 icons).",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
]);
