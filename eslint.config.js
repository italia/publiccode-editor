import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

const e2eFiles = ['e2e/**/*.ts', 'playwright.config.ts']

export default tseslint.config(
  // What .eslintignore had (ESLint 10 no longer reads it), plus build output.
  {
    ignores: [
      '**/__mocks__',
      '**/__tests__',
      '.go',
      'dist',
      'dist-italy',
      'docs',
      'playwright-report',
      'src/generated',
      'test-results',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    ignores: e2eFiles,
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      // The rules eslint-plugin-react-hooks 5 recommended: 7 adds the React
      // Compiler ones (refs, purity, ...) to `recommended`, a separate change.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  // No debug output in the app, only warnings and errors. The scripts print
  // their progress on purpose.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  // Playwright e2e suite: Node globals, no React rules (the `use` callback of
  // Playwright fixtures trips react-hooks/rules-of-hooks).
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: e2eFiles,
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node, ...globals.browser },
    },
  },
)
