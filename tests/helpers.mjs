import path from 'node:path'
import { describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'
import { RuleTester } from 'eslint'
import tseslint from 'typescript-eslint'

/** The skill's template folder, which mirrors a target repo root. */
export const TEMPLATES = path.resolve(
  import.meta.dirname,
  '../skills/frontend-guardrails/assets/templates'
)

/** Absolute path of a file inside the template repo (rules read filenames). */
export const file = (rel) => path.join(TEMPLATES, rel)

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

/** A RuleTester for TS + JSX; it reads ESLint's cwd when created. */
export const makeRuleTester = () =>
  new RuleTester({
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  })

export const ruleTester = makeRuleTester()

const load = async (rel) =>
  import(pathToFileURL(path.join(TEMPLATES, rel)).href)

export const guards = (await load('eslint/project-guards.js')).default
export const config = await load('eslint.config.js')

/** A project rule by id (without the `project/` prefix). */
export const rule = (id) => {
  const r = guards.rules[id]
  if (r === undefined) {
    throw new Error(`no project rule ${id}`)
  }
  return r
}
