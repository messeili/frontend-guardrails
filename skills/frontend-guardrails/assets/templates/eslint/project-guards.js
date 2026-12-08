/**
 * Project-specific ESLint rules, one id each so the ratchet can promote them
 * independently. Each rule encodes a line of AGENTS.md "Code rules".
 */
import path from 'node:path'
import tseslint from 'typescript-eslint'
import {
  noLiteralFallback,
  noNullChecksInComponents,
  noNullishConversion,
} from './guards/nullish.js'
import {
  noInNarrowing,
  preferSwitchOrMap,
  recordKeyMustBeUnion,
  unionRequiresDiscriminant,
} from './guards/unions.js'

// typescript-eslint's no-restricted-imports under two project ids, so the
// pure-module (error) and component (warn) layers ratchet independently and
// a file matched by both globs gets both rule sets (see eslint.config.js).
const restrictedImports = tseslint.plugin.rules['no-restricted-imports']

const selectorRule = (selector, message, description) => ({
  meta: { type: 'problem', docs: { description }, schema: [] },
  create: (context) => ({
    [selector]: (node) => context.report({ node, message }),
  }),
})

// Class strings may hold short hex (#fff); elsewhere only #rrggbb / #rrggbbaa
// count, so ids like '#add' or '#dead' are not mistaken for colors.
const HEX_ANY =
  /(^|[^\w&/])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])/
const HEX_LONG = /(^|[^\w&/])#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w-])/
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/
const ARBITRARY = /\[[^\]\s]*\]/g
const CLASS_CALLEES = new Set(['cn', 'cva', 'clsx', 'twMerge', 'cx', 'tv'])
const TOKENS_HINT =
  'Use theme tokens from src/index.css (bg-primary, text-muted-foreground, var(--chart-1)).'

/**
 * True when a string holds a hard-coded color. In class strings the Tailwind
 * [..] values are better-tailwindcss' job, so they are skipped there.
 * Color functions built on a token (oklch(from var(--chart-1) ...)) are fine.
 */
const hasColor = (text, inClass = false) => {
  const t = inClass ? text.replace(ARBITRARY, '') : text
  const hex = inClass ? HEX_ANY : HEX_LONG
  return hex.test(t) || (COLOR_FN.test(t) && !/var\(--/.test(t))
}

/**
 * True inside className, cn()/cva()-style calls or a style prop: strings there
 * are CSS, so short hex (#fff) counts as a color too.
 */
const isClassContext = (context, node) =>
  context.sourceCode
    .getAncestors(node)
    .some(
      (a) =>
        (a.type === 'JSXAttribute' &&
          (a.name.name === 'className' || a.name.name === 'style')) ||
        (a.type === 'CallExpression' && CLASS_CALLEES.has(a.callee.name))
    )

/** Flags hard-coded colors in string and template literals. */
const noHardcodedColors = {
  meta: {
    type: 'problem',
    docs: { description: 'Colors come from theme tokens, not literals.' },
    schema: [],
  },
  create(context) {
    const message = `Hard-coded color. ${TOKENS_HINT}`
    const check = (node, text) => {
      if (hasColor(text, isClassContext(context, node))) {
        context.report({ node, message })
      }
    }
    return {
      Literal(node) {
        if (typeof node.value === 'string') {
          check(node, node.value)
        }
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw)
      },
    }
  },
}

// Physical left/right utilities, with variants (md:, hover:) and negatives (-ml-2).
const PHYSICAL_CLASS =
  /(^|[\s:])-?(ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br)(-|\s|$)|(^|[\s:])(text|float|clear)-(left|right)(\s|$)/

/** Physical direction classes in className, cn()/cva()-style calls. */
const noPhysicalDirectionClasses = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Tailwind classes must use logical direction utilities (RTL support).',
    },
    schema: [],
  },
  create(context) {
    const message =
      'Physical direction class breaks RTL. Use ms-/me-/ps-/pe-/start-/end-/text-start/text-end, border-s/e, rounded-s/e.'
    const inClasses = (node) =>
      context.sourceCode
        .getAncestors(node)
        .some(
          (a) =>
            (a.type === 'JSXAttribute' && a.name.name === 'className') ||
            (a.type === 'CallExpression' && CLASS_CALLEES.has(a.callee.name))
        )
    const check = (node, text) => {
      if (
        typeof text === 'string' &&
        PHYSICAL_CLASS.test(text) &&
        inClasses(node)
      ) {
        context.report({ node, message })
      }
    }
    return {
      Literal: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.cooked),
    }
  },
}

/** Key name of an object property when it is static ('--w', ['--w'], --w). */
function staticKey(prop) {
  let k = prop.key
  while (k.type === 'TSAsExpression') {
    k = k.expression
  }
  if (k.type === 'Literal') {
    return String(k.value)
  }
  if (k.type === 'Identifier' && !prop.computed) {
    return k.name
  }
  if (k.type === 'TemplateLiteral' && k.expressions.length === 0) {
    return k.quasis[0].value.cooked
  }
  return null
}

/** True for `{ '--a': x, ['--b']: y }`, optionally cast with as/satisfies. */
function isCustomPropertiesOnly(expr) {
  let node = expr
  while (
    node?.type === 'TSAsExpression' ||
    node?.type === 'TSSatisfiesExpression'
  ) {
    node = node.expression
  }
  return (
    node?.type === 'ObjectExpression' &&
    node.properties.length > 0 &&
    node.properties.every(
      (p) => p.type === 'Property' && staticKey(p)?.startsWith('--')
    )
  )
}

/** Flags JSX `style` props unless they only set CSS custom properties. */
const noInlineStyles = {
  meta: {
    type: 'problem',
    docs: { description: 'No inline styles; style with Tailwind classes.' },
    schema: [],
  },
  create(context) {
    return {
      'JSXAttribute[name.name="style"]'(node) {
        const expr =
          node.value?.type === 'JSXExpressionContainer'
            ? node.value.expression
            : null
        if (isCustomPropertiesOnly(expr)) {
          return
        }
        context.report({
          node,
          message:
            "No inline styles. Use Tailwind classes; pass dynamic values as CSS custom properties read by a class (style={{ '--w': pct }} + w-(--w)).",
        })
      },
    }
  },
}

const MAX_USE_STATE = 4
const MAX_PROPS = 8
const PASCAL = /^[A-Z][A-Za-z0-9]*$/
const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
])

const ruleMeta = (description) => ({
  type: 'suggestion',
  docs: { description },
  schema: [],
})

/** Function inside `x`, unwrapping memo(), forwardRef() and similar calls. */
function unwrapFunction(x) {
  let node = x
  while (node?.type === 'CallExpression') {
    node = node.arguments[0]
  }
  return FUNCTION_TYPES.has(node?.type) ? node : null
}

/** Functions declared by one top-level statement as { name, id, fn, isDefault }. */
function statementFunctions(stmt) {
  const isDefault = stmt.type === 'ExportDefaultDeclaration'
  const decl = stmt.type.startsWith('Export') ? stmt.declaration : stmt
  if (decl?.type === 'FunctionDeclaration') {
    const name = decl.id?.name ?? 'default'
    return [{ name, id: decl.id ?? decl, fn: decl, isDefault }]
  }
  if (decl?.type === 'VariableDeclaration') {
    return decl.declarations
      .map((d) => ({ name: d.id.name, id: d.id, fn: unwrapFunction(d.init) }))
      .filter((f) => f.fn && f.name)
  }
  const fn = isDefault && unwrapFunction(decl)
  return fn ? [{ name: 'default', id: decl, fn, isDefault }] : []
}

/** Top-level functions of a module, exported or not. */
const topLevelFunctions = (program) => program.body.flatMap(statementFunctions)

/** Name in `export default Name`, if the module has one. */
const defaultExportName = (program) =>
  program.body.find(
    (s) =>
      s.type === 'ExportDefaultDeclaration' &&
      s.declaration.type === 'Identifier'
  )?.declaration.name

/** File name squashed for comparison: order-summary-card.tsx -> ordersummarycard. */
const squash = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The component a file is named after: default export, then file-name match. */
function mainComponent(renderers, program, filename) {
  const defaultName = defaultExportName(program)
  const base = squash(
    filename
      .split(/[\\/]/)
      .pop()
      .replace(/\.\w+$/, '')
  )
  return (
    renderers.find((f) => f.isDefault || f.name === defaultName) ??
    renderers.find((f) => squash(f.name) === base) ??
    renderers[0]
  )
}

/** Nearest enclosing function of a node, or null at module level. */
function enclosingFunction(context, node) {
  const ancestors = context.sourceCode.getAncestors(node)
  for (let i = ancestors.length - 1; i >= 0; i--) {
    if (FUNCTION_TYPES.has(ancestors[i].type)) {
      return ancestors[i]
    }
  }
  return null
}

/** Flags modules with more than one top-level function that renders JSX. */
const oneComponentPerFile = {
  meta: ruleMeta('One component per file.'),
  create(context) {
    const withJsx = new Set()
    const mark = (node) => {
      const ancestors = context.sourceCode.getAncestors(node)
      const top = ancestors.find((a) => FUNCTION_TYPES.has(a.type))
      if (top) {
        withJsx.add(top)
      }
    }
    return {
      JSXElement: mark,
      JSXFragment: mark,
      'Program:exit'(program) {
        // PascalCase renderers only: lowercase render helpers and hooks that
        // return JSX (column cell renderers) are not components.
        const renderers = topLevelFunctions(program).filter(
          (f) => withJsx.has(f.fn) && (f.isDefault || PASCAL.test(f.name))
        )
        if (renderers.length < 2) {
          return
        }
        const main = mainComponent(renderers, program, context.filename)
        for (const f of renderers) {
          if (f === main) {
            continue
          }
          context.report({
            node: f.id,
            message: `\`${f.name}\` is a second component in this file (main: \`${main.name}\`). One component per file: move it to its own file in the feature folder.`,
          })
        }
      },
    }
  },
}

/** Flags a function body with more than MAX_USE_STATE useState calls. */
const maxUseState = {
  meta: ruleMeta(`At most ${MAX_USE_STATE} useState calls per function.`),
  create(context) {
    const counts = new Map()
    return {
      'CallExpression[callee.name="useState"], CallExpression[callee.property.name="useState"]'(
        node
      ) {
        const fn = enclosingFunction(context, node)
        if (!fn) {
          return
        }
        const n = (counts.get(fn) ?? 0) + 1
        counts.set(fn, n)
        if (n === MAX_USE_STATE + 1) {
          context.report({
            node,
            message: `More than ${MAX_USE_STATE} useState calls. Derive values during render, group related state in useReducer or a custom hook, or move shareable UI state to the URL (nuqs).`,
          })
        }
      },
    }
  },
}

/** Member count of a local interface or object type alias, by name. */
function localTypeSizes(program) {
  const sizes = new Map()
  for (const stmt of program.body) {
    const decl =
      stmt.type === 'ExportNamedDeclaration' ? stmt.declaration : stmt
    if (decl?.type === 'TSInterfaceDeclaration') {
      sizes.set(decl.id.name, decl.body.body.length)
    } else if (
      decl?.type === 'TSTypeAliasDeclaration' &&
      decl.typeAnnotation.type === 'TSTypeLiteral'
    ) {
      sizes.set(decl.id.name, decl.typeAnnotation.members.length)
    }
  }
  return sizes
}

const FC_TYPES = /^(FC|FunctionComponent|VFC)$/

/** Props type name from `(p: Props)` or `const X: React.FC<Props> = ...`. */
function propsTypeName(f, param) {
  const own = param.typeAnnotation?.typeAnnotation?.typeName?.name
  if (own) {
    return own
  }
  const ref = f.id.typeAnnotation?.typeAnnotation
  const fcName = ref?.typeName?.right?.name ?? ref?.typeName?.name ?? ''
  if (!FC_TYPES.test(fcName)) {
    return ''
  }
  const args = ref.typeArguments ?? ref.typeParameters
  return args?.params[0]?.typeName?.name ?? ''
}

/** Flags components whose props (destructured or local type) exceed MAX_PROPS. */
const maxComponentProps = {
  meta: ruleMeta(`Components take at most ${MAX_PROPS} props.`),
  create(context) {
    return {
      'Program:exit'(program) {
        const sizes = localTypeSizes(program)
        for (const f of topLevelFunctions(program)) {
          const param = f.fn.params[0]
          if (!PASCAL.test(f.name) || !param) {
            continue
          }
          const destructured =
            param.type === 'ObjectPattern'
              ? param.properties.filter((p) => p.type === 'Property').length
              : 0
          const typeName = propsTypeName(f, param)
          const count = Math.max(destructured, sizes.get(typeName) ?? 0)
          if (count > MAX_PROPS) {
            context.report({
              node: f.id,
              message: `\`${f.name}\` takes ${count} props (max ${MAX_PROPS}). Pass the domain object plus a small options object, or compose with children/slots.`,
            })
          }
        }
      },
    }
  },
}

const SRC_DIR = path.resolve(import.meta.dirname, '..', 'src')

/** Module specifiers that point at a relative path ('./x', '../x'). */
const isRelativeSpecifier = (value) =>
  typeof value === 'string' && /^\.\.?(\/|$)/.test(value)

/**
 * Relative imports become `@/` imports. The fix resolves the target from the
 * importing file and only rewrites paths that stay inside src/.
 */
const noRelativeImports = {
  meta: {
    type: 'suggestion',
    fixable: 'code',
    docs: { description: 'Import from src through the @/ alias.' },
    schema: [],
  },
  create(context) {
    const fileDir = path.dirname(context.filename)
    const check = (source) => {
      if (!source || !isRelativeSpecifier(source.value)) {
        return
      }
      const target = path.resolve(fileDir, source.value)
      const fromSrc = path.relative(SRC_DIR, target)
      const outsideSrc =
        fromSrc === '..' ||
        fromSrc.startsWith(`..${path.sep}`) ||
        path.isAbsolute(fromSrc)
      // No fix for src itself ('' would become '@/') or for files outside src.
      const canFix = fromSrc !== '' && !outsideSrc
      context.report({
        node: source,
        message: `Use the @/ alias instead of the relative path '${source.value}'.`,
        fix: canFix
          ? (fixer) => {
              const quote = source.raw[0]
              const alias = `@/${fromSrc.split(path.sep).join('/')}`
              return fixer.replaceText(source, `${quote}${alias}${quote}`)
            }
          : null,
      })
    }
    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) =>
        node.source.type === 'Literal' && check(node.source),
    }
  },
}

/** Module specifiers of the i18n layer: i18next, react-i18next, @/i18n/... */
const I18N_MODULE = /(^|\/)(i18n|i18next|react-i18next)(\/|$)/

/** Variable `name` visible from `scope`, walking up to the module scope. */
function findVariable(scope, name) {
  for (let s = scope; s; s = s.upper) {
    const v = s.set.get(name)
    if (v) {
      return v
    }
  }
  return null
}

const isTFunctionType = (typeAnnotation) =>
  typeAnnotation?.type === 'TSTypeReference' &&
  typeAnnotation.typeName.type === 'Identifier' &&
  typeAnnotation.typeName.name === 'TFunction'

const isUseTranslationCall = (node) =>
  node?.type === 'CallExpression' &&
  (node.callee.name === 'useTranslation' ||
    node.callee.property?.name === 'useTranslation')

const isI18nImport = (def) =>
  def.type === 'ImportBinding' && I18N_MODULE.test(def.parent.source.value)

/** Key of the ObjectPattern property that binds `id` (`{ t }`, `{ t: tr }`). */
const patternKey = (id) =>
  id.parent?.type === 'Property' && id.parent.parent?.type === 'ObjectPattern'
    ? id.parent.key.name
    : null

/** True for `i18n` / `i18next`: an i18n import or the useTranslation() result. */
function isI18nInstance(variable) {
  return variable.defs.some(
    (def) =>
      isI18nImport(def) ||
      (def.type === 'Variable' &&
        isUseTranslationCall(def.node.init) &&
        (def.node.id.type === 'Identifier' || patternKey(def.name) === 'i18n'))
  )
}

/** True when `node` (an Identifier) is the i18n `t`, resolved through its binding. */
function isTranslateIdentifier(context, node) {
  const variable = findVariable(context.sourceCode.getScope(node), node.name)
  if (!variable) {
    return false
  }
  return variable.defs.some((def) => {
    if (def.type === 'ImportBinding') {
      return isI18nImport(def) && def.node.imported?.name === 't'
    }
    if (def.type === 'Parameter') {
      // (t: TFunction) or ({ t }: { t: TFunction })
      if (isTFunctionType(def.name.typeAnnotation?.typeAnnotation)) {
        return true
      }
      const key = patternKey(def.name)
      const members =
        def.name.parent.parent.typeAnnotation?.typeAnnotation?.members ?? []
      return members.some(
        (m) =>
          m.key?.name === key &&
          isTFunctionType(m.typeAnnotation?.typeAnnotation)
      )
    }
    if (def.type === 'Variable') {
      const init = def.node.init
      // const { t } = useTranslation()  |  const t = i18n.t
      return (
        (isUseTranslationCall(init) && patternKey(def.name) === 't') ||
        isTranslateMember(context, init)
      )
    }
    return false
  })
}

/** True for `i18n.t` / `i18next.t` / `useTranslation().t`. */
function isTranslateMember(context, node) {
  if (
    node?.type !== 'MemberExpression' ||
    node.computed ||
    node.property.name !== 't'
  ) {
    return false
  }
  if (isUseTranslationCall(node.object)) {
    return true
  }
  if (node.object.type !== 'Identifier') {
    return false
  }
  const variable = findVariable(
    context.sourceCode.getScope(node),
    node.object.name
  )
  return variable
    ? isI18nInstance(variable)
    : /^(i18n|i18next)$/.test(node.object.name)
}

const isTranslateFn = (context, node) =>
  (node.type === 'Identifier' && isTranslateIdentifier(context, node)) ||
  isTranslateMember(context, node)

/** Nodes in a call argument that are `t`: the argument itself or `{ t }` props. */
function translateArgumentNodes(context, arg) {
  if (isTranslateFn(context, arg)) {
    return [arg]
  }
  if (arg.type !== 'ObjectExpression') {
    return []
  }
  return arg.properties.filter(
    (p) => p.type === 'Property' && isTranslateFn(context, p.value)
  )
}

/** True for i18next's `TFunction` type: imported, or `i18next.TFunction`. */
function isTFunctionReference(context, typeName) {
  const scope = context.sourceCode.getScope(typeName)
  if (typeName.type === 'Identifier' && typeName.name === 'TFunction') {
    const variable = findVariable(scope, 'TFunction')
    return !variable || variable.defs.some(isI18nImport)
  }
  if (
    typeName.type === 'TSQualifiedName' &&
    typeName.right.name === 'TFunction' &&
    typeName.left.type === 'Identifier'
  ) {
    const variable = findVariable(scope, typeName.left.name)
    return variable
      ? variable.defs.some(isI18nImport)
      : /^(i18n|i18next)$/.test(typeName.left.name)
  }
  return false
}

/**
 * The i18n `t` stays in components: helpers return keys (or parts) and the
 * component translates. Flags `t` passed as a call argument (also inside an
 * object argument, `fn({ t })`), as a JSX prop, and `TFunction` in app types.
 */
const noTArgument = {
  meta: {
    type: 'problem',
    docs: { description: 'Never pass the i18next t function around.' },
    schema: [],
  },
  create(context) {
    const message =
      'Do not pass `t`. Return the translation key (and params) and call t(key) in the component.'
    const check = (call) => {
      for (const arg of call.arguments) {
        for (const node of translateArgumentNodes(context, arg)) {
          context.report({ node, message })
        }
      }
    }
    return {
      CallExpression: check,
      NewExpression: check,
      'JSXAttribute > JSXExpressionContainer'(node) {
        if (isTranslateFn(context, node.expression)) {
          context.report({ node: node.parent, message })
        }
      },
      TSTypeReference(node) {
        if (isTFunctionReference(context, node.typeName)) {
          context.report({
            node,
            message:
              'Do not type a parameter or prop as TFunction. Return keys from helpers and translate in the component.',
          })
        }
      },
    }
  },
}

// namespace.area.leaf, camelCase segments, 2 to 4 segments (AGENTS.md > i18n keys).
const SEMANTIC_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*){1,3}$/

/** Static text of a string literal or an expression-free template, else null. */
function staticString(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked
  }
  return null
}

/** Flags literal translation keys that are not semantic dot paths. */
const semanticI18nKey = {
  meta: {
    type: 'problem',
    docs: { description: 'Translation keys are semantic dot paths.' },
    schema: [],
  },
  create(context) {
    const check = (node, key) => {
      if (key !== null && !SEMANTIC_KEY.test(key)) {
        context.report({
          node,
          message: `Translation key '${key}' is not semantic. Use namespace.area.leaf in camelCase (e.g. tasks.form.titleRequired), 2 to 4 segments; see AGENTS.md > i18n keys.`,
        })
      }
    }
    return {
      CallExpression(node) {
        if (isTranslateFn(context, node.callee)) {
          check(node.arguments[0], staticString(node.arguments[0]))
        }
      },
      'JSXAttribute[name.name="i18nKey"]'(node) {
        const value =
          node.value?.type === 'JSXExpressionContainer'
            ? node.value.expression
            : node.value
        check(node, staticString(value))
      },
    }
  },
}

const ZOD_MODULE = /^zod(\/|$)/
const SCHEMA_FACTORY = /^(get|create|build|make)\w*Schema$/
const FORM_HOOK = /^(useForm|useFormContext)$/
const COMPONENT_OR_HOOK = /^([A-Z]\w*|use[A-Z]\w*)$/

/** Identifier at the root of `a.b().c()`-style chains, or null. */
function rootIdentifier(expr) {
  let node = expr
  for (;;) {
    if (node?.type === 'MemberExpression') {
      node = node.object
    } else if (node?.type === 'CallExpression') {
      node = node.callee
    } else if (node?.type === 'ChainExpression') {
      node = node.expression
    } else {
      break
    }
  }
  return node?.type === 'Identifier' ? node : null
}

/** True when `node` is a call in a zod builder chain (`z` imported from zod). */
function isZodCall(context, node) {
  const root = rootIdentifier(node.callee)
  if (!root || root === node.callee) {
    return false
  }
  const variable = findVariable(context.sourceCode.getScope(root), root.name)
  return variable
    ? variable.defs.some(
        (d) =>
          d.type === 'ImportBinding' && ZOD_MODULE.test(d.parent.source.value)
      )
    : root.name === 'z'
}

/** Name of the top-level function a node sits in, or null at module level. */
function topLevelFunctionName(context, node) {
  const top = context.sourceCode
    .getAncestors(node)
    .find((a) => FUNCTION_TYPES.has(a.type))
  if (!top) {
    return null
  }
  if (top.id?.name) {
    return top.id.name
  }
  const parent = top.parent
  if (parent?.type === 'VariableDeclarator') {
    return parent.id.name ?? null
  }
  // memo(() => ...) / forwardRef(...) wrapped in a const.
  if (
    parent?.type === 'CallExpression' &&
    parent.parent?.type === 'VariableDeclarator'
  ) {
    return parent.parent.id.name ?? null
  }
  return null
}

/** True when some ancestor call is part of a zod chain. */
const insideZodChain = (context, node) =>
  context.sourceCode
    .getAncestors(node)
    .some((a) => a.type === 'CallExpression' && isZodCall(context, a))

/**
 * Zod schemas are static module-level values in model/. Flags zod builder
 * calls and `getXSchema()`/`createXSchema()` factory calls inside a component
 * or hook, where they would rebuild the schema on every render.
 */
const staticZodSchema = {
  meta: {
    type: 'problem',
    docs: { description: 'Zod schemas are static module-level values.' },
    schema: [],
  },
  create(context) {
    const report = (node, what) => {
      const owner = topLevelFunctionName(context, node)
      if (!owner || !COMPONENT_OR_HOOK.test(owner)) {
        return
      }
      context.report({
        node,
        message: `${what} inside \`${owner}\`. Define the schema once at module level in the feature's model/ (messages are translation keys) and pass it to zodResolver.`,
      })
    }
    return {
      CallExpression(node) {
        if (isZodCall(context, node)) {
          if (!insideZodChain(context, node)) {
            report(node, 'Zod schema built')
          }
          return
        }
        if (
          node.callee.type === 'Identifier' &&
          SCHEMA_FACTORY.test(node.callee.name)
        ) {
          report(node, `Schema factory \`${node.callee.name}()\` called`)
        }
      },
    }
  },
}

/** Flags `t(...)` inside a zod chain: messages are keys, FormError translates. */
const noTInSchema = {
  meta: {
    type: 'problem',
    docs: { description: 'Zod messages are translation keys, not t() calls.' },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node
        const isT =
          isTranslateFn(context, callee) ||
          (callee.type === 'Identifier' && callee.name === 't')
        if (isT && insideZodChain(context, node)) {
          context.report({
            node,
            message:
              "Zod messages are translation keys, not translated strings: write message: 'tasks.form.titleRequired' and let <FormError> translate it.",
          })
        }
      },
    }
  },
}

/** Property named `name` on an object expression, or undefined. */
const objectProperty = (obj, name) =>
  obj.properties.find((p) => p.type === 'Property' && staticKey(p) === name)

/** useForm options object when it is a literal without spreads, else null. */
function formOptionsOf(node) {
  const arg = node.arguments[0]
  if (!arg) {
    return { properties: [] }
  }
  if (arg.type !== 'ObjectExpression') {
    return null
  }
  return arg.properties.some((p) => p.type === 'SpreadElement') ? null : arg
}

/** One rule per missing useForm option (`resolver`, `defaultValues`/`values`). */
const formOptionRule = (names, message) => ({
  meta: {
    type: 'problem',
    docs: { description: `useForm sets ${names.join(' or ')}.` },
    schema: [],
  },
  create: (context) => ({
    'CallExpression[callee.name="useForm"], CallExpression[callee.property.name="useForm"]'(
      node
    ) {
      const options = formOptionsOf(node)
      if (options && !names.some((n) => objectProperty(options, n))) {
        context.report({ node: node.callee, message })
      }
    },
  }),
})

/** True when `id` is bound to a useForm()/useFormContext() result (or a part of it). */
function isFormBinding(context, id) {
  const variable = findVariable(context.sourceCode.getScope(id), id.name)
  if (!variable) {
    return false
  }
  return variable.defs.some((def) => {
    if (def.type === 'Variable') {
      const callee = def.node.init?.callee
      return (
        (callee?.type === 'Identifier' && FORM_HOOK.test(callee.name)) ||
        (callee?.type === 'MemberExpression' &&
          FORM_HOOK.test(callee.property.name ?? ''))
      )
    }
    if (def.type === 'Parameter') {
      const ref = def.name.typeAnnotation?.typeAnnotation
      return ref?.typeName?.name === 'UseFormReturn'
    }
    return false
  })
}

/** True when the call sits in the callback of a useEffect()/useLayoutEffect(). */
const insideEffect = (context, node) =>
  context.sourceCode.getAncestors(node).some((a) => {
    const callee = a.type === 'CallExpression' ? a.callee : null
    const name = callee?.name ?? callee?.property?.name ?? ''
    return (
      /^use(Layout)?Effect$/.test(name) &&
      FUNCTION_TYPES.has(a.arguments[0]?.type)
    )
  })

/**
 * Form values are not synced in effects. Flags `form.setValue(...)` and
 * `form.reset(...)` (on a useForm/useFormContext result) inside useEffect.
 */
const noFormSyncEffect = {
  meta: {
    type: 'problem',
    docs: { description: 'No useEffect that writes form values.' },
    schema: [],
  },
  create(context) {
    return {
      'CallExpression[callee.type="MemberExpression"][callee.property.name=/^(setValue|reset)$/]'(
        node
      ) {
        const obj = node.callee.object
        if (obj.type !== 'Identifier') {
          return
        }
        if (!(isFormBinding(context, obj) || obj.name === 'form')) {
          return
        }
        if (insideEffect(context, node)) {
          context.report({
            node: node.callee,
            message: `No \`${node.callee.property.name}\` in useEffect. Server data goes in useForm({ values }) or a key remount; derived fields use a form.subscribe / watch callback or are computed on submit.`,
          })
        }
      },
    }
  },
}

// QueryClient methods that take a key (or { queryKey }) as first argument.
const QUERY_CLIENT_KEY_METHODS =
  /^(invalidateQueries|setQueryData|getQueryData|getQueryState|setQueriesData|removeQueries|resetQueries|cancelQueries|refetchQueries|prefetchQuery|fetchQuery|ensureQueryData)$/

/** True for `['literal', ...]` / [`tpl`, ...]: a key typed out instead of a helper. */
const startsWithLiteral = (node) =>
  node?.type === 'ArrayExpression' &&
  node.elements[0] &&
  (node.elements[0].type === 'Literal' ||
    node.elements[0].type === 'TemplateLiteral')

/**
 * Query keys come from the `get…QueryKey` / `queryOptions()` helpers next to
 * the endpoint, never typed out at the call site. Flags `queryKey: ['x', ...]`
 * and `queryClient.<method>(['x', ...])` outside the API layer.
 */
const queryKeyHelpers = {
  meta: {
    type: 'problem',
    docs: { description: 'Query keys come from the endpoint key helpers.' },
    schema: [],
  },
  create(context) {
    const message =
      'Hand-built query key. Use the endpoint helper (getXQueryKey(params), the queryOptions() next to the endpoint) or invalidateQueriesByEndpoint; literal keys drift from the hook that owns them.'
    return {
      'Property[key.name="queryKey"]'(node) {
        if (startsWithLiteral(node.value)) {
          context.report({ node: node.value, message })
        }
      },
      'CallExpression[callee.type="MemberExpression"]'(node) {
        if (
          QUERY_CLIENT_KEY_METHODS.test(node.callee.property.name ?? '') &&
          startsWithLiteral(node.arguments[0])
        ) {
          context.report({ node: node.arguments[0], message })
        }
      },
    }
  },
}

/**
 * Path of an import target relative to the repo root (`src/...`), or null for
 * packages. Resolves the `@/` alias and relative specifiers.
 */
function targetPath(context, spec) {
  if (spec.startsWith('@/')) {
    return `src/${spec.slice(2)}`
  }
  if (!isRelativeSpecifier(spec)) {
    return null
  }
  const abs = path.resolve(path.dirname(context.filename), spec)
  return path.relative(context.cwd, abs).split(path.sep).join('/')
}

/** Index of the first layer whose pattern matches `rel`, or -1. */
const layerIndex = (layers, rel) =>
  rel === null ? -1 : layers.findIndex((l) => l.re.test(rel))

/**
 * Layers import downward only (options: ordered layers, top first). Same-layer
 * imports are allowed; between features, feature-public-api applies.
 */
const layerBoundaries = {
  meta: {
    type: 'problem',
    docs: { description: 'Layers import only from their own layer or below.' },
    schema: [
      {
        type: 'object',
        properties: {
          layers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                pattern: { type: 'string' },
              },
              required: ['name', 'pattern'],
              additionalProperties: false,
            },
          },
        },
        required: ['layers'],
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const layers = (context.options[0]?.layers ?? []).map((l) => ({
      name: l.name,
      re: new RegExp(l.pattern),
    }))
    const self = path
      .relative(context.cwd, context.filename)
      .split(path.sep)
      .join('/')
    const own = layerIndex(layers, self)
    if (own === -1) {
      return {}
    }
    const order = layers.map((l) => l.name).join(' > ')
    const check = (source) => {
      if (typeof source?.value !== 'string') {
        return
      }
      const target = layerIndex(layers, targetPath(context, source.value))
      if (target !== -1 && target < own) {
        context.report({
          node: source,
          message: `Layer "${layers[own].name}" cannot import from "${layers[target].name}" (layers import downward only: ${order}). Move the shared piece down a layer, or pass it in from above.`,
        })
      }
    }
    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) =>
        node.source.type === 'Literal' && check(node.source),
    }
  },
}

const FEATURE_OF_FILE = /[\\/]src[\\/]features[\\/]([^\\/]+)[\\/]/
const FEATURE_IMPORT = /^@\/features\/([^/]+)(\/.*)?$/

/** Another feature is imported only through its public index (@/features/x). */
const featurePublicApi = {
  meta: ruleMeta('Features import each other only through their index.'),
  create(context) {
    const own = FEATURE_OF_FILE.exec(context.filename)?.[1]
    const check = (source) => {
      const m = FEATURE_IMPORT.exec(String(source?.value))
      if (!m || m[1] === own || m[2] === undefined) {
        return
      }
      context.report({
        node: source,
        message: `Deep import into feature "${m[1]}". Import from @/features/${m[1]} and export what you need from its index.ts.`,
      })
    }
    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) =>
        node.source.type === 'Literal' && check(node.source),
    }
  },
}

export default {
  meta: { name: 'project-guards' },
  rules: {
    'no-relative-imports': noRelativeImports,
    // Feature boundaries: other features only through their index.ts.
    'feature-public-api': featurePublicApi,
    'no-t-argument': noTArgument,
    // Architecture (AGENTS.md > Architecture); options in eslint.config.js.
    'layer-boundaries': layerBoundaries,
    'pure-module-imports': restrictedImports,
    'ui-agnostic-imports': restrictedImports,
    'component-imports': restrictedImports,
    'hook-imports': restrictedImports,
    'semantic-i18n-key': semanticI18nKey,
    // Forms (AGENTS.md > Forms).
    'static-zod-schema': staticZodSchema,
    'no-t-in-schema': noTInSchema,
    'use-form-resolver': formOptionRule(
      ['resolver'],
      'useForm without a resolver. Validate with zodResolver(schema) from a static schema in model/; no manual validation.'
    ),
    'use-form-default-values': formOptionRule(
      ['defaultValues', 'values'],
      'useForm without defaultValues (or values). Give every field a default so inputs never switch from uncontrolled to controlled.'
    ),
    'no-form-sync-effect': noFormSyncEffect,
    // API calls (AGENTS.md > API calls); globs and options in eslint.config.js.
    'http-client-imports': restrictedImports,
    'query-key-helpers': queryKeyHelpers,
    'no-fetch': selectorRule(
      'CallExpression[callee.name="fetch"], CallExpression[callee.object.name=/^(window|globalThis|self)$/][callee.property.name="fetch"]',
      'No fetch() outside the API layer. Add the endpoint to features/<x>/api (on httpClient) or regenerate with Orval, and call it from a feature hook.',
      'Every request goes through the shared Axios instance.'
    ),
    'no-physical-direction-classes': noPhysicalDirectionClasses,
    'no-import-meta-env': selectorRule(
      'MemberExpression[object.type="MetaProperty"][property.name="env"]',
      'Read env through `env` from @/shared/config/env, not import.meta.env.',
      'Environment variables are validated once in src/shared/config/env.ts.'
    ),
    'no-raw-role-strings': selectorRule(
      // ADAPT: the project's role enum values.
      'BinaryExpression[operator=/^[!=]==?$/] > Literal[value=/^(ADMIN|EDITOR|VIEWER)$/]',
      'Compare against the generated enums or use the shared predicates (ADAPT: e.g. @/shared/lib/permissions).',
      'Role checks go through enums and shared predicates.'
    ),
    'no-direct-web-storage': selectorRule(
      'MemberExpression[object.name=/^(sessionStorage|localStorage)$/], MemberExpression[object.name=/^(window|globalThis|self)$/][property.name=/^(sessionStorage|localStorage)$/]',
      'Go through src/shared/api/session.ts (or another storage helper) instead of touching web storage directly.',
      'Web storage access is centralised so keys and serialisation stay consistent.'
    ),
    // Null handling (AGENTS.md > Null handling), eslint/guards/nullish.js.
    'no-literal-fallback': noLiteralFallback,
    'no-null-checks-in-components': noNullChecksInComponents,
    'no-nullish-conversion': noNullishConversion,
    // Unions and enums (AGENTS.md > Unions and enums), eslint/guards/unions.js.
    'no-in-narrowing': noInNarrowing,
    'union-requires-discriminant': unionRequiresDiscriminant,
    'record-key-must-be-union': recordKeyMustBeUnion,
    'prefer-switch-or-map': preferSwitchOrMap,
    'no-hardcoded-colors': noHardcodedColors,
    'no-inline-styles': noInlineStyles,
    'no-css-file-imports': selectorRule(
      'ImportDeclaration[source.value=/\\.(css|scss|sass|less|styl|pcss)$/]',
      'No component CSS files. Style with Tailwind utilities; theme tokens live in src/index.css (imported once in src/main.tsx).',
      'src/index.css is the only stylesheet.'
    ),
    'one-component-per-file': oneComponentPerFile,
    'max-use-state': maxUseState,
    'max-component-props': maxComponentProps,
    'zustand-selector-required': selectorRule(
      'CallExpression[callee.name=/^use[A-Z]\\w*Store$/][arguments.length=0]',
      'Pass a selector (useXStore((s) => s.field)); a whole-store subscription re-renders on every change.',
      'Zustand stores are read through a selector.'
    ),
  },
}
