import path from 'node:path'
import pluginQuery from '@tanstack/eslint-plugin-query'
import betterTailwind from 'eslint-plugin-better-tailwindcss'
import i18next from 'eslint-plugin-i18next'
import reactHooks from 'eslint-plugin-react-hooks'
import noEffect from 'eslint-plugin-react-you-might-not-need-an-effect'
import tseslint from 'typescript-eslint'
import projectGuards from './eslint/project-guards.js'

// Biome owns formatting, core JS/TS rules, a11y and complexity (see biome.json).
// ESLint is kept only for React semantics that Biome does not cover:
// react-hooks v7 (incl. React Compiler rules), effect misuse, TanStack Query,
// i18n literals, Tailwind class checks (better-tailwindcss reads the theme from
// src/index.css) and the project guards in eslint/project-guards.js.
//
// Two tiers (AGENTS.md > Tooling contract; scripts/lint-changed.mjs gates them):
// - Tier 1 `error` (red): every rule but tier 2. Touch a file and the whole
//   file must be clean, except the legacy files listed in
//   scripts/lint-changed.mjs, which are gated on changed lines only.
// - Tier 2 `warn` (yellow): size/structure rules (TIER_2 here, Biome's
//   noExcessiveLines*/noExcessiveCognitiveComplexity). Changed lines only.
// Any finding in a new file blocks. Old violations are counted in
// lint-baseline.json; `pnpm lint` fails only when a count goes up.
// Plugin presets' `warn` rules are raised to `error` by tierLevels() below.

// Non-Tailwind class names that exist on purpose (see the comment on each).
// New shared helpers go in src/index.css as `@utility`, which Tailwind
// registers, so they never need an entry here.
// ADAPT: regexes for non-Tailwind class names that exist on purpose, each with
// a comment saying why. Start empty; prefer `@utility` in src/index.css.
const TAILWIND_UNKNOWN_ALLOWED = []

const THEME_TOKENS =
  'Use a theme token (bg-primary, text-muted-foreground, border-border, fill-chart-1) from src/index.css.'
const TAILWIND_RESTRICTED = [
  {
    pattern: String.raw`\[[^\]]*(#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\(|color-mix\()`,
    message: `Arbitrary color value. ${THEME_TOKENS}`,
  },
  {
    pattern: String.raw`(^|:)text-\[(?:length:)?\d*\.?\d+(px|rem)\](\/\S+)?$`,
    message:
      'Arbitrary font size. Use the type scale (text-xs, text-sm, text-base...).',
  },
  {
    pattern: String.raw`(^|:)font-\[\d+\]$`,
    message:
      'Arbitrary font weight. Use font-normal / font-medium / font-semibold / font-bold.',
  },
  // ADAPT: palette utilities bypass the theme. Greenfield: keep. Brownfield:
  // keep and let lint-ratchet baseline the existing hits. Needs success /
  // warning / info tokens in src/index.css for status colors.
  {
    pattern: String.raw`(^|:)(text|bg|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|decoration|shadow|accent|caret)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(\/\d+)?$`,
    message: `Tailwind palette color. ${THEME_TOKENS}`,
  },
  {
    pattern: '(^|:)!|!$',
    message:
      'No important modifier. Fix the conflict with cn() / a variant instead of forcing it.',
  },
]

// Tier 2: size and structure rules, gated on changed lines only.
const TIER_2 = new Set([
  'project/one-component-per-file',
  'project/max-use-state',
  'project/max-component-props',
  // ADAPT: migration rules. Brownfield repos with many existing findings
  // keep them here (changed lines only). Greenfield repos delete the lines
  // below this comment so they become tier 1.
  'project/component-imports',
  'project/semantic-i18n-key',
  '@typescript-eslint/strict-boolean-expressions',
  '@typescript-eslint/prefer-nullish-coalescing',
  'project/no-literal-fallback',
  'project/no-null-checks-in-components',
])

// Architecture layers (AGENTS.md > Architecture). Patterns are regexes so the
// relative form (../api/x) is caught too until no-relative-imports rewrites it;
// `(/|$)` keeps `react` from matching `react-dropzone`.
const PURE_MODULE_HINT =
  'Pure module (model/ or utils/): no React, i18n, routing, query, store or URL-state imports. Put the glue in a hook under features/<x>/hooks/.'
const PURE_MODULE_IMPORTS = {
  patterns: [
    {
      regex:
        '^(react|react-dom|react-i18next|i18next|nuqs|react-router(-dom)?)(/|$)',
      message: PURE_MODULE_HINT,
    },
    { regex: '^@tanstack/', message: PURE_MODULE_HINT },
    {
      regex: String.raw`^(@/|(\./|\.\./)+)(i18n|stores)(/|$)`,
      message: PURE_MODULE_HINT,
    },
    {
      regex: String.raw`^(@/|(\./|\.\./)+)api/(?!generated/model(/|$))`,
      allowTypeImports: true,
      message:
        'Pure modules take only types and @/api/generated/model/** from the API layer. Call the endpoint from a hook and pass the data in.',
    },
  ],
}
const COMPONENT_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^(@/|(\./|\.\./)+)api(/|$)`,
      allowTypeImports: true,
      message:
        'Components only render. Read server state through a feature hook (features/<x>/hooks/), not @/api (types are fine).',
    },
    {
      regex: String.raw`^(@/|(\./|\.\./)+)stores(/|$)`,
      message:
        'Components read stores through a feature hook that applies the selector, not @/stores directly.',
    },
    {
      regex: '^@tanstack/react-query(/|$)',
      message:
        'No @tanstack/react-query in components. Wrap the query or mutation in a feature hook.',
    },
    {
      // ADAPT: the module holding role / permission predicates.
      regex: String.raw`^(@/|(\./|\.\./)+)constants/route-permissions$`,
      message:
        'Role and permission predicates belong in a hook or route guard; expose a boolean from a feature hook.',
    },
  ],
}

const HTTP_CLIENT_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^axios(/|$)|^(@/|(\./|\.\./)+)api/instances(/|$)`,
      allowTypeImports: true,
      message:
        'HTTP goes through src/api: add the endpoint to src/api/manual (httpClient) or regenerate, then call it from a feature hook.',
    },
  ],
}

/**
 * Severity is the tier: rules in TIER_2 are `warn`, every other enabled rule is
 * `error` (presets included). `off` stays off. Moving a rule between tiers is
 * one edit to TIER_2.
 */
function tierLevels(configs) {
  const level = (v, to) => {
    const on = (x) => x === 'warn' || x === 1 || x === 'error' || x === 2
    if (on(v)) {
      return to
    }
    if (Array.isArray(v) && on(v[0])) {
      return [to, ...v.slice(1)]
    }
    return v
  }
  return configs.map((c) =>
    c.rules
      ? {
          ...c,
          rules: Object.fromEntries(
            Object.entries(c.rules).map(([k, v]) => [
              k,
              level(v, TIER_2.has(k) ? 'warn' : 'error'),
            ])
          ),
        }
      : c
  )
}

const config = tseslint.config(
  { ignores: ['dist', 'src/components/ui', 'src/api/generated'] },
  {
    files: ['**/*.{ts,tsx,mts,cts,jsx}'],
    plugins: { project: projectGuards },
    extends: [
      ...pluginQuery.configs['flat/recommended'],
      reactHooks.configs.flat.recommended,
      noEffect.configs.recommended,
      i18next.configs['flat/recommended'],
    ],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // React Compiler rules.
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/set-state-in-render': 'error',
      'react-hooks/refs': 'error',
      'react-hooks/immutability': 'error',
      'react-hooks/purity': 'error',
      'react-hooks/static-components': 'error',
      'react-hooks/error-boundaries': 'error',
      'react-hooks/globals': 'error',
      'react-hooks/preserve-manual-memoization': 'error',
      'react-hooks/use-memo': 'error',
      'react-hooks/void-use-memo': 'error',
      'react-hooks/unsupported-syntax': 'error',
      'react-hooks/component-hook-factories': 'error',
      'react-hooks/config': 'error',
      'react-hooks/gating': 'error',
      // Informational "compilation skipped" notes for TanStack Table; not actionable.
      'react-hooks/incompatible-library': 'off',
      // Keys and queryFn live together in queryOptions() (AGENTS.md > API calls).
      '@tanstack/query/prefer-query-options': 'error',
      'i18next/no-literal-string': ['error', { mode: 'jsx-text-only' }],
      // Project guards (eslint/project-guards.js). Biome's noNestedTernary
      // already covers nested ternaries, so there is no guard for that here.
      'project/no-physical-direction-classes': 'error',
      'project/no-import-meta-env': 'error',
      'project/no-raw-role-strings': 'error',
      'project/no-direct-web-storage': 'error',
      // Imports inside src go through the @/ alias, never ./ or ../ (autofix).
      'project/no-relative-imports': 'error',
      // Features talk to each other only through their index.ts.
      'project/feature-public-api': 'error',
      // Helpers return keys; the i18n t function never leaves the component.
      'project/no-t-argument': 'error',
      // Literal keys are semantic dot paths (AGENTS.md > i18n keys). Tier 2.
      'project/semantic-i18n-key': 'warn',
      // Forms (AGENTS.md > Forms): static schema in model/, keys as messages,
      // zodResolver + defaultValues, no effects writing form values.
      'project/static-zod-schema': 'error',
      'project/no-t-in-schema': 'error',
      'project/use-form-resolver': 'error',
      'project/use-form-default-values': 'error',
      'project/no-form-sync-effect': 'error',
      // Component structure (AGENTS.md > Components). Tier 2.
      'project/one-component-per-file': 'warn',
      'project/max-use-state': 'warn',
      'project/max-component-props': 'warn',
      'project/zustand-selector-required': 'error',
      'no-warning-comments': [
        'error',
        { terms: ['todo', 'fixme', 'xxx', 'hack'], location: 'start' },
      ],
    },
  },
  {
    // Type-aware rules (AGENTS.md > Null handling, Unions and enums). The
    files: ['src/**/*.{ts,tsx}'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Tier 1: unions, enums and type assertions.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {
          considerDefaultExhaustiveForUnions: false,
          requireDefaultForNonUnion: true,
        },
      ],
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
      'project/no-in-narrowing': 'error',
      'project/union-requires-discriminant': 'error',
      'project/record-key-must-be-union': 'error',
      'project/prefer-switch-or-map': 'error',
      // Tier 2 (see TIER_2): null handling. no-unnecessary-condition stays off until
      // noUncheckedIndexedAccess is on and responses are parsed with Zod;
      // before that it flags guards on fields the API does send as null.
      '@typescript-eslint/strict-boolean-expressions': [
        'warn',
        {
          allowString: true,
          allowNullableString: true,
          allowNumber: false,
          allowNullableNumber: false,
          allowNullableObject: true,
          allowNullableBoolean: true,
          allowAny: false,
        },
      ],
      // `str || 'x'` treats '' as missing on purpose; numbers and objects use ??.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'warn',
        { ignorePrimitives: { string: true } },
      ],
    },
  },
  {
    // Defaults are decided in model/ mappers, never at the point of use.
    // src/api is the boundary too; its manual hooks mirror Orval's generated
    // code, which narrows mutation options with `in`.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/model/**', 'src/api/**'],
    rules: { 'project/no-literal-fallback': 'warn' },
  },
  {
    files: ['src/api/**'],
    rules: { 'project/no-in-narrowing': 'off' },
  },
  {
    // null <-> undefined is converted once, at the boundary.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/api/**', 'src/**/model/**'],
    rules: { 'project/no-nullish-conversion': 'error' },
  },
  {
    // Components render complete view models; null handling lives in model/.
    files: ['src/features/**/components/**/*.tsx', 'src/components/**/*.tsx'],
    rules: { 'project/no-null-checks-in-components': 'warn' },
  },
  {
    // Tailwind-only styling (app code only; build config may need literal
    // colors). Class order is Biome's (useTailwindSortedClasses)
    // and physical left/right is project/no-physical-direction-classes, so the
    // plugin's ordering and logical-property rules stay off.
    files: ['src/**/*.tsx', 'src/**/*.ts'],
    plugins: { 'better-tailwindcss': betterTailwind },
    // Absolute, so editor ESLint servers started elsewhere still find it.
    settings: {
      'better-tailwindcss': {
        entryPoint: path.join(import.meta.dirname, 'src/index.css'),
      },
    },
    rules: {
      // Any class Tailwind does not generate is a custom CSS class.
      'better-tailwindcss/no-unknown-classes': [
        'error',
        { ignore: TAILWIND_UNKNOWN_ALLOWED },
      ],
      'better-tailwindcss/no-restricted-classes': [
        'error',
        { restrict: TAILWIND_RESTRICTED },
      ],
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-conflicting-classes': 'error',
      'project/no-hardcoded-colors': 'error',
      'project/no-inline-styles': 'error',
      'project/no-css-file-imports': 'error',
    },
  },
  {
    // Business rules are plain TypeScript: no React, no glue libraries.
    files: ['src/**/model/**', 'src/**/utils/**', 'src/utils/**'],
    rules: { 'project/pure-module-imports': ['error', PURE_MODULE_IMPORTS] },
  },
  {
    // Components only render; data access goes through feature hooks. Tier 2.
    files: ['src/features/**/components/**/*.tsx', 'src/components/**/*.tsx'],
    rules: { 'project/component-imports': ['warn', COMPONENT_IMPORTS] },
  },
  {
    // Requests go through src/api: no axios / httpClient elsewhere (types ok).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/api/**', 'src/main.tsx'],
    rules: {
      'project/http-client-imports': ['error', HTTP_CLIENT_IMPORTS],
    },
  },
  {
    files: ['src/features/**', 'src/components/**', 'src/hooks/**'],
    rules: { 'project/no-fetch': 'error' },
  },
  {
    // Query keys are typed out only next to the endpoint (src/api, features/<x>/api).
    files: [
      'src/features/**',
      'src/components/**',
      'src/hooks/**',
      'src/utils/**',
      'src/stores/**',
    ],
    ignores: ['src/features/**/api/**'],
    rules: { 'project/query-key-helpers': 'error' },
  },
  {
    // The helpers these guards point people to must be allowed to do the thing.
    files: ['src/config/env.ts'],
    rules: { 'project/no-import-meta-env': 'off' },
  },
  {
    // ADAPT: brand logos that must keep trademark colors.
    files: ['src/components/icons/**'],
    rules: { 'project/no-hardcoded-colors': 'off' },
  },
  {
    // Icon sets are many tiny SVG components on purpose.
    files: ['src/components/icons/**', 'src/**/*-icons.tsx'],
    rules: { 'project/one-component-per-file': 'off' },
  },
  {
    files: ['src/main.tsx'],
    rules: { 'project/no-css-file-imports': 'off' },
  },
  {
    // ADAPT: the one module allowed to touch web storage.
    files: ['src/utils/session.ts'],
    rules: { 'project/no-direct-web-storage': 'off' },
  }
)

// Named exports are for the kit's tests; ESLint reads only the default export.
export {
  COMPONENT_IMPORTS,
  HTTP_CLIENT_IMPORTS,
  PURE_MODULE_IMPORTS,
  TAILWIND_RESTRICTED,
  TIER_2,
}
export default tierLevels(config)
