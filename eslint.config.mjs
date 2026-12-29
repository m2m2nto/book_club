import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.vercel/**',
      // Other checkouts, and folders the browser tests delete while running.
      '**/.claude/**',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        // Express counts an error handler's arguments, so it may need one it
        // does not use. Without this, the lint error invites removing it.
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='use'] > :function[params.length=3][params.0.name=/^_?err/i]",
          message:
            'Express only treats this as an error handler if it takes four arguments.',
        },
      ],
    },
  },
  {
    // Vercel compiles the shared package to .js but its exports point to .ts,
    // so importing a value from it crashes the deployed function.
    files: ['api/**/*.ts', 'packages/server/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@book-club/shared',
              allowTypeImports: true,
              message: 'Import only types from the shared package here.',
            },
          ],
        },
      ],
    },
  },
  {
    // A missed await on a database call can skip a check or lose a write. In a
    // browser test it makes the test pass or fail by chance.
    files: ['packages/server/src/**/*.ts', 'api/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: ['./packages/server/tsconfig.json', './tsconfig.tools.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // `void` hides a rejection, which stops the whole server. Use .catch().
      '@typescript-eslint/no-floating-promises': [
        'error',
        { ignoreVoid: false },
      ],
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    // check:repo reads env.ts to make sure Docker passes every setting on, so
    // a setting read anywhere else would be missed.
    files: ['packages/server/src/**/*.ts'],
    ignores: ['packages/server/src/env.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read settings from env.ts.',
        },
      ],
    },
  },
];
