import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

const e2eFiles = ['e2e/**/*.ts', 'playwright.config.ts']

export default tseslint.config(
  { ignores: ['.go', 'dist', 'dist-italy', 'playwright-report', 'test-results'] },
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
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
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
