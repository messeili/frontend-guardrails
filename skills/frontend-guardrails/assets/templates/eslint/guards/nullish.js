/**
 * Null-handling guards (AGENTS.md > Null handling). Empty values are resolved
 * once, in model/ mappers; components render a view model that is already
 * complete, and nothing invents a value for missing data.
 */

const isNullLiteral = (node) => node?.type === 'Literal' && node.raw === 'null'
const isUndefined = (node) =>
  node?.type === 'Identifier' && node.name === 'undefined'
const isNullish = (node) => isNullLiteral(node) || isUndefined(node)

/** True for a string/number literal (also `-1` and a template without expressions). */
const isValueLiteral = (node) => {
  if (!node) {
    return false
  }
  if (node.type === 'Literal') {
    return typeof node.value === 'string' || typeof node.value === 'number'
  }
  if (node.type === 'UnaryExpression' && node.operator === '-') {
    return isValueLiteral(node.argument)
  }
  return node.type === 'TemplateLiteral' && node.expressions.length === 0
}

const FALLBACK_OPERATORS = new Set(['??', '||'])

/** `x ?? 0`, `x || ''`, `x ?? '-'`: a made-up value hides missing data. */
export const noLiteralFallback = {
  meta: {
    type: 'problem',
    docs: { description: 'No literal fallback values for missing data.' },
    schema: [],
  },
  create(context) {
    const message =
      'Literal fallback for missing data (?? 0, || "", ?? "-"). Resolve the empty case in a domain/ mapper (a named default or an explicit missing state) and render that.'
    return {
      LogicalExpression(node) {
        if (
          FALLBACK_OPERATORS.has(node.operator) &&
          isValueLiteral(node.right)
        ) {
          context.report({ node: node.right, message })
        }
      },
    }
  },
}

const EQUALITY = new Set(['==', '!=', '===', '!=='])

/** Components get complete view models: no `!= null`, `=== undefined` or `??`. */
export const noNullChecksInComponents = {
  meta: {
    type: 'problem',
    docs: { description: 'Components do not handle null or undefined.' },
    schema: [],
  },
  create(context) {
    const message =
      'Null handling in a component. Map the DTO to a view model in domain/ (resolve empty values there, or use a discriminated union) and render it as is.'
    return {
      BinaryExpression(node) {
        if (
          EQUALITY.has(node.operator) &&
          (isNullish(node.left) || isNullish(node.right))
        ) {
          context.report({ node, message })
        }
      },
      'LogicalExpression[operator="??"]'(node) {
        context.report({ node, message })
      },
    }
  },
}

/**
 * `x ?? undefined`, `x ?? null`, `x || null`: switching between the two empty
 * values belongs at the boundary (the API layer, domain/), see eslint.config.js.
 * `str || undefined` is allowed: it turns '' into "no value", not null.
 */
export const noNullishConversion = {
  meta: {
    type: 'problem',
    docs: { description: 'No converting between null and undefined.' },
    schema: [],
  },
  create(context) {
    const message =
      'null/undefined conversion outside the boundary. Convert once in a domain/ mapper or the API layer (JSON bodies that clear a field, query results); the rest of the app reads the mapped value.'
    return {
      LogicalExpression(node) {
        const isConversion =
          (node.operator === '??' && isNullish(node.right)) ||
          (node.operator === '||' && isNullLiteral(node.right))
        if (isConversion) {
          context.report({ node, message })
        }
      },
    }
  },
}
