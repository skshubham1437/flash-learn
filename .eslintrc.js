/* Flat config compatible ESLint configuration for ESLint 9+.
   Converted from legacy object config that used the `parser` key
   (which causes the "parser key not supported in flat config" error).

   This file exports an array (flat config) and places the parser under
   `languageOptions.parser` as required by the new system. It also
   loads the TypeScript and Prettier plugins and preserves the project's
   previous rules (as a minimal, equivalent set).
*/

module.exports = [
  {
    files: ['**/*.{ts,tsx,js}'],
    languageOptions: {
      parser: require('@typescript-eslint/parser'),
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': require('@typescript-eslint/eslint-plugin'),
      prettier: require('eslint-plugin-prettier'),
    },
    rules: {
      'prettier/prettier': 'error',
      '@typescript-eslint/no-explicit-any': 'off',
      'no-console': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },
  // ignore build and deps folders
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
];
