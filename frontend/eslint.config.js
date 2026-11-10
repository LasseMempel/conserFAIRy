import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// ADR-0018: React escapes text; raw HTML is never rendered.
const NO_RAW_HTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: 'Raw HTML is not allowed (ADR-0018). Render text, or sanitize in a reviewed component.',
}
// AGENTS.md: UI strings go through i18n. Catches literal text and literal user-visible attributes in app code.
const NO_HARDCODED_TEXT = [
  { selector: 'JSXText[value=/\\p{L}/u]', message: 'UI text must use t() from react-i18next.' },
  {
    selector: "JSXAttribute[name.name=/^(alt|title|placeholder|aria-label)$/] > Literal[value=/\\p{L}/u]",
    message: 'UI text must use t() from react-i18next.',
  },
]

export default defineConfig([
  globalIgnores(['dist', 'src/api']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'no-restricted-syntax': ['error', NO_RAW_HTML],
    },
  },
  {
    files: ['src/components/**/*.tsx', 'src/pages/**/*.tsx', 'src/layouts/**/*.tsx', 'src/App.tsx'],
    ignores: ['**/*.test.tsx', 'src/components/ui/**'],
    rules: {
      'no-restricted-syntax': ['error', NO_RAW_HTML, ...NO_HARDCODED_TEXT],
    },
  },
  {
    // shadcn/ui scaffold files (components + hooks) legitimately export
    // non-component helpers and query the browser inside effects; these are
    // generated, library-style files where fast-refresh and the
    // set-state-in-effect rules do not apply.
    files: ['src/components/ui/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,ts}'],
    rules: {
      'react-refresh/only-export-components': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])
