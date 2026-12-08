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

// Architecture (AGENTS.md > Architecture; references/architecture.md).
// Patterns are regexes so the relative form (../api/x) is caught too until
// no-relative-imports rewrites it; `(/|$)` keeps `react` from matching
// `react-dropzone`.

// ADAPT: the layers, top to bottom, as path regexes from the repo root. A file
// may import from its own layer and the layers below it, never above.
// Brownfield: map the repo's existing folders here before moving anything.
const LAYERS = {
  layers: [
    { name: 'app', pattern: '^src/(app/|main\\.tsx$|index\\.css$)' },
    { name: 'pages', pattern: '^src/pages/' },
    { name: 'features', pattern: '^src/features/' },
    { name: 'domain', pattern: '^src/domain/' },
    { name: 'shared', pattern: '^src/shared/' },
  ],
}

const REL = String.raw`(@/|(\./|\.\./)+)`
// UI and glue libraries: none of them belong in business logic.
const UI_LIBS = String.raw`^(react|react-dom|react-i18next|nuqs|react-router(-dom)?|react-hook-form|@hookform/resolvers|zustand|axios|sonner|lucide-react|class-variance-authority|cn|clsx|tailwind-merge|framer-motion|motion|@base-ui/react|@radix-ui/[^/]+)(/|$)`

const DOMAIN_HINT =
  'Business logic is framework-free TypeScript: no React, UI, i18n, routing, data fetching or state libraries. Take plain values in, return plain values (or translation keys); wire it to React in features/<x>/hooks/.'
// Business logic (features/<x>/domain, src/domain) and pure shared helpers.
const PURE_MODULE_IMPORTS = {
  patterns: [
    { regex: UI_LIBS, message: DOMAIN_HINT },
    { regex: '^@tanstack/', message: DOMAIN_HINT },
    {
      // i18next types (ParseKeys for TranslationKey) are fine; the runtime is not.
      regex: '^i18next(/|$)',
      allowTypeImports: true,
      message: DOMAIN_HINT,
    },
    {
      regex: String.raw`^${REL}(app|pages)(/|$)|^${REL}shared/(ui|i18n|config)(/|$)`,
      message: DOMAIN_HINT,
    },
    {
      regex: String.raw`^${REL}features/[^/]+/(ui|hooks)(/|$)|^(\./|\.\./)+(ui|hooks)(/|$)`,
      message: `${DOMAIN_HINT} The domain is the bottom of a feature: ui and hooks import it, never the reverse.`,
    },
    {
      // Types (DTOs) from the API layer are fine; calling it is not.
      regex: String.raw`^${REL}(shared/api|features/[^/]+/api)(/(?!generated/model(/|$))|$)|^(\./|\.\./)+api(/|$)`,
      allowTypeImports: true,
      message:
        'Business logic takes only types from the API layer. Call the endpoint from a hook and pass the data in.',
    },
  ],
}

const SHARED_UI_HINT =
  'Shared UI is business-agnostic: it knows no features, pages, domain types, API, i18n, routing or app state. Take data, text and callbacks as props; translate and fetch in the feature that uses it.'
// The design system (src/shared/ui, shadcn primitives excluded): reusable in
// any app, so no knowledge of this one. Type imports count too.
const SHARED_UI_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^${REL}(app|pages|features|domain)(/|$)|^${REL}shared/(api|i18n|config|types)(/|$)`,
      message: SHARED_UI_HINT,
    },
    {
      regex: String.raw`^(react-i18next|i18next|nuqs|react-router(-dom)?|zustand|axios|react-hook-form)(/|$)|^@tanstack/`,
      message: SHARED_UI_HINT,
    },
  ],
}

// Feature UI and pages: render only; data, permissions and state come from
// the feature's hooks.
const COMPONENT_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^${REL}(shared/api|features/[^/]+/api)(/|$)|^(\./|\.\./)+api(/|$)`,
      allowTypeImports: true,
      message:
        'Components only render. Read server state through a feature hook (features/<x>/hooks/), not the API layer (types are fine).',
    },
    {
      regex: '^(@tanstack/react-query|zustand|axios)(/|$)',
      message:
        'No data or store libraries in components. Wrap the query, mutation or store selector in a feature hook.',
    },
    {
      regex: String.raw`^${REL}(features/[^/]+/)?stores?(/|$)`,
      message:
        'Components read stores through a feature hook that applies the selector.',
    },
    {
      // ADAPT: the module holding role / permission predicates.
      regex: String.raw`^${REL}shared/lib/permissions$`,
      message:
        'Role and permission predicates belong in a hook or route guard; expose a boolean from a feature hook.',
    },
  ],
}

// Hooks sit between ui and domain: they never import the feature's UI.
const HOOK_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^${REL}features/[^/]+/ui(/|$)|^(\./|\.\./)+ui(/|$)|^${REL}(pages|app)(/|$)`,
      message:
        'Hooks return values and callbacks; they do not import components, pages or the app shell.',
    },
  ],
}

const HTTP_CLIENT_IMPORTS = {
  patterns: [
    {
      regex: String.raw`^axios(/|$)|^${REL}shared/api/(http-client|query-client)(/|$)`,
      allowTypeImports: true,
      message:
        'HTTP goes through the API layer: add the endpoint to features/<x>/api (on httpClient) or regenerate with Orval, then call it from a feature hook.',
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
  // Vendored and generated code: shadcn primitives and Orval output.
  { ignores: ['dist', 'src/shared/ui/primitives', 'src/shared/api/generated'] },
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
      // Forms (AGENTS.md > Forms): static schema in domain/, keys as messages,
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
    // Defaults are decided in domain/ mappers, never at the point of use. The
    // API layer is the boundary too; manual endpoint hooks mirror Orval's
    // generated code, which narrows mutation options with `in`.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/domain/**', 'src/shared/api/**', 'src/features/*/api/**'],
    rules: { 'project/no-literal-fallback': 'warn' },
  },
  {
    files: ['src/shared/api/**', 'src/features/*/api/**'],
    rules: { 'project/no-in-narrowing': 'off' },
  },
  {
    // null <-> undefined is converted once, at the boundary.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/api/**', 'src/features/*/api/**', 'src/**/domain/**'],
    rules: { 'project/no-nullish-conversion': 'error' },
  },
  {
    // Components render complete view models; null handling lives in domain/.
    files: ['src/**/ui/**/*.tsx', 'src/pages/**/*.tsx'],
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
    // Layers import downward only: app > pages > features > domain > shared.
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'project/layer-boundaries': ['error', LAYERS] },
  },
  {
    // Business logic is framework-free: no React, UI, i18n, data or state libs.
    files: ['src/**/domain/**', 'src/shared/lib/**', 'src/shared/types/**'],
    rules: { 'project/pure-module-imports': ['error', PURE_MODULE_IMPORTS] },
  },
  {
    // The design system knows nothing about this app's business.
    files: ['src/shared/ui/**'],
    rules: { 'project/ui-agnostic-imports': ['error', SHARED_UI_IMPORTS] },
  },
  {
    // Feature UI and pages only render; data access goes through hooks.
    files: ['src/features/*/ui/**/*.tsx', 'src/pages/**/*.tsx'],
    rules: { 'project/component-imports': ['warn', COMPONENT_IMPORTS] },
  },
  {
    files: ['src/features/*/hooks/**'],
    rules: { 'project/hook-imports': ['error', HOOK_IMPORTS] },
  },
  {
    // Requests go through the API layer: no axios / httpClient elsewhere (types ok).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/api/**', 'src/features/*/api/**', 'src/main.tsx'],
    rules: {
      'project/http-client-imports': ['error', HTTP_CLIENT_IMPORTS],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/api/**'],
    rules: { 'project/no-fetch': 'error' },
  },
  {
    // Query keys are typed out only next to the endpoint (the API layer).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/api/**', 'src/features/*/api/**'],
    rules: { 'project/query-key-helpers': 'error' },
  },
  {
    // The helpers these guards point people to must be allowed to do the thing.
    files: ['src/shared/config/env.ts'],
    rules: { 'project/no-import-meta-env': 'off' },
  },
  {
    // ADAPT: brand logos that must keep trademark colors.
    files: ['src/shared/ui/icons/**'],
    rules: { 'project/no-hardcoded-colors': 'off' },
  },
  {
    // Icon sets are many tiny SVG components on purpose.
    files: ['src/shared/ui/icons/**', 'src/**/*-icons.tsx'],
    rules: { 'project/one-component-per-file': 'off' },
  },
  {
    files: ['src/main.tsx'],
    rules: { 'project/no-css-file-imports': 'off' },
  },
  {
    // ADAPT: the one module allowed to touch web storage.
    files: ['src/shared/api/session.ts'],
    rules: { 'project/no-direct-web-storage': 'off' },
  }
)

// Named exports are for the kit's tests; ESLint reads only the default export.
export {
  COMPONENT_IMPORTS,
  HOOK_IMPORTS,
  HTTP_CLIENT_IMPORTS,
  LAYERS,
  PURE_MODULE_IMPORTS,
  SHARED_UI_IMPORTS,
  TAILWIND_RESTRICTED,
  TIER_2,
}
export default tierLevels(config)
