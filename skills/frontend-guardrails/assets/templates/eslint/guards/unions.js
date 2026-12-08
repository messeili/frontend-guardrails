/**
 * Union and enum guards (AGENTS.md > Unions and enums). Variants are tagged
 * unions, enum maps are keyed by the enum, and branching on a value goes
 * through a switch or a map so @typescript-eslint/switch-exhaustiveness-check
 * and tsc can prove every case is handled.
 */

const isFunction = (node) =>
  node.type === 'FunctionDeclaration' ||
  node.type === 'FunctionExpression' ||
  node.type === 'ArrowFunctionExpression'

/** True inside a user-defined type guard (`(v): v is X =>`). */
const insideTypeGuard = (context, node) =>
  context.sourceCode
    .getAncestors(node)
    .some(
      (a) =>
        isFunction(a) &&
        a.returnType?.typeAnnotation?.type === 'TSTypePredicate'
    )

/** `'text' in label` narrows on shape; tag the union with `kind` instead. */
export const noInNarrowing = {
  meta: {
    type: 'problem',
    docs: { description: 'Narrow unions by a kind tag, not by `in`.' },
    schema: [],
  },
  create(context) {
    const message =
      "Narrowing with 'key' in value. Give the union a literal `kind` tag and switch on it; `in` is only allowed inside a type guard (v): v is X."
    return {
      'BinaryExpression[operator="in"][left.type="Literal"]'(node) {
        if (!insideTypeGuard(context, node)) {
          context.report({ node, message })
        }
      },
    }
  },
}

/** True for `'a'` or `'a' | 'b'`: a tag type made only of literals. */
const isLiteralTagType = (type) =>
  type?.type === 'TSLiteralType' ||
  (type?.type === 'TSUnionType' &&
    type.types.every((t) => t.type === 'TSLiteralType'))

/** Property name of `kind` or `'kind'`, or undefined for computed keys. */
const keyName = (key) => {
  if (key.type === 'Identifier') {
    return key.name
  }
  return key.type === 'Literal' ? String(key.value) : undefined
}

/** Names of the required members typed as a literal (`kind: 'a'`). */
const literalKeys = (typeLiteral) =>
  typeLiteral.members
    .filter(
      (m) =>
        m.type === 'TSPropertySignature' &&
        !m.optional &&
        !m.computed &&
        isLiteralTagType(m.typeAnnotation?.typeAnnotation)
    )
    .map((m) => keyName(m.key))
    .filter((name) => name !== undefined)

/** An object-type union must share a literal discriminant (kind, type, status...). */
export const unionRequiresDiscriminant = {
  meta: {
    type: 'problem',
    docs: { description: 'Object unions carry a shared literal tag.' },
    schema: [],
  },
  create(context) {
    const message =
      "Object union without a shared literal tag. Add a discriminant to every member (kind: 'a' | kind: 'b') so it can be narrowed with a switch."
    return {
      TSUnionType(node) {
        const members = node.types
        if (
          members.length < 2 ||
          !members.every((m) => m.type === 'TSTypeLiteral')
        ) {
          return
        }
        const [first, ...rest] = members.map(literalKeys)
        const shared = first.filter((key) =>
          rest.every((keys) => keys.includes(key))
        )
        if (shared.length === 0) {
          context.report({ node, message })
        }
      },
    }
  },
}

/** True for `{ A: 1, 'B': 2 }`: at least one entry, all with static keys. */
const isStaticMap = (object) =>
  object?.type === 'ObjectExpression' &&
  object.properties.length > 0 &&
  object.properties.every((p) => p.type === 'Property' && !p.computed)

/**
 * True when a Record<string, …> types a fixed lookup map (a const or a
 * `satisfies` with static keys). An empty `{}` filled at runtime is a real
 * string-keyed dictionary and is left alone.
 */
const typesALookupMap = (node) => {
  const parent = node.parent
  if (parent.type === 'TSSatisfiesExpression') {
    return isStaticMap(parent.expression)
  }
  const declarator = parent.parent?.parent
  return (
    parent.type === 'TSTypeAnnotation' &&
    declarator?.type === 'VariableDeclarator' &&
    isStaticMap(declarator.init)
  )
}

/** Lookup maps are keyed by the enum/union so a missing key fails tsc. */
export const recordKeyMustBeUnion = {
  meta: {
    type: 'problem',
    docs: { description: 'Lookup maps are keyed by a union, not string.' },
    schema: [],
  },
  create(context) {
    const message =
      'Lookup map keyed by string. Key it by the enum or union (Record<Status, Key>, or Partial<Record<…>> when some keys are left out on purpose) so a new value fails tsc.'
    return {
      'TSTypeReference[typeName.name="Record"]'(node) {
        const keyType = node.typeArguments?.params[0]
        if (keyType?.type === 'TSStringKeyword' && typesALookupMap(node)) {
          context.report({ node, message })
        }
      },
    }
  },
}

const EQUALITY = new Set(['===', '=='])
const MIN_CHAIN = 3

/** True for a string or number literal (a union member or enum value). */
const isValueLiteral = (node) =>
  node.type === 'Literal' &&
  (typeof node.value === 'string' || typeof node.value === 'number')

/** True for `typeof x`, whose checks are type tests, not value branches. */
const isTypeofTest = (node) =>
  node.type === 'UnaryExpression' && node.operator === 'typeof'

/** Source text of the value compared against a literal, or undefined. */
const comparedValue = (context, test) => {
  if (test?.type !== 'BinaryExpression' || !EQUALITY.has(test.operator)) {
    return
  }
  const [value, literal] = isValueLiteral(test.right)
    ? [test.left, test.right]
    : [test.right, test.left]
  if (!isValueLiteral(literal) || isTypeofTest(value)) {
    return
  }
  return context.sourceCode.getText(value)
}

/** Number of links in an if/else-if or ternary chain comparing one value. */
const chainLength = (context, node) => {
  const value = comparedValue(context, node.test)
  let length = 0
  let link = node
  while (
    value !== undefined &&
    link?.type === node.type &&
    comparedValue(context, link.test) === value
  ) {
    length++
    link = link.alternate
  }
  return length
}

/** if/else and ternary chains over one value become a switch or a map. */
export const preferSwitchOrMap = {
  meta: {
    type: 'problem',
    docs: { description: 'Branch on a value with a switch or a map.' },
    schema: [],
  },
  create(context) {
    const message =
      'Three or more comparisons of one value. Use a switch (checked for exhaustiveness) or a Record<Union, …> map.'
    const check = (node) => {
      const isTail =
        node.parent.type === node.type && node.parent.alternate === node
      if (!isTail && chainLength(context, node) >= MIN_CHAIN) {
        context.report({ node, message })
      }
    }
    return { IfStatement: check, ConditionalExpression: check }
  },
}
