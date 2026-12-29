import tseslint from 'typescript-eslint'
import globals from 'globals'
export default tseslint.config(
  {
    ignores: [
      'dist',
      'playwright-report',
      'test-results',
      'supabase/functions',
      '.agents/**',
      'design-system/**',
      'fellowship-of-the-cart/**',
      'poka-svezhee/dist/**',
    ],
  },
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
)
