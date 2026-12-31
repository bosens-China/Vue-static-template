import type { CallExpression, Node } from 'oxc-parser'
import {
  type AstScope,
  type AstScopeAnalysis,
  analyzeAstScope,
  isNonReferenceKeyPosition,
  walkScopedRuntimeAst,
} from '../../../utils/ast.js'

/** Methods safe ONLY when called on a known value / local `ref.value` (no in-place mutation). */
export const REF_VALUE_READ_METHODS = new Set(
  'at charAt charCodeAt codePointAt concat endsWith entries every filter find findIndex flat flatMap forEach get has includes indexOf join keys lastIndexOf localeCompare map match matchAll padEnd padStart reduce reduceRight repeat replace replaceAll search slice some split startsWith substring test toFixed toLowerCase toPrecision toReversed toSorted toSpliced toString toUpperCase trim trimEnd trimStart valueOf values with'.split(
    ' ',
  ),
)

/** Side-effect-free global functions safe in arbitrary expressions (no callbacks). */
export const PURE_GLOBAL_FNS = new Set(
  'Boolean Number String parseInt parseFloat isNaN isFinite encodeURI encodeURIComponent decodeURI decodeURIComponent href'.split(
    ' ',
  ),
)

/** Side-effect-free static namespace methods safe in arbitrary expressions (excludes Math.random, Object.assign, etc.). */
export const PURE_STATIC_NS: Readonly<Record<string, ReadonlySet<string>>> = {
  Math: new Set(
    'abs acos acosh asin asinh atan atan2 atanh cbrt ceil clz32 cos cosh exp expm1 floor fround hypot imul log log1p log10 log2 max min pow round sign sin sinh sqrt tan tanh trunc'.split(
      ' ',
    ),
  ),
  JSON: new Set(['parse', 'stringify']),
  Array: new Set(['isArray', 'from', 'of']),
  Object: new Set('keys values entries fromEntries hasOwn is'.split(' ')),
  Number: new Set('isFinite isInteger isNaN isSafeInteger parseInt parseFloat'.split(' ')),
  String: new Set(['fromCharCode', 'fromCodePoint', 'raw']),
}

/** Narrow side-effect-free value methods with no callback arguments and no common service side effects. */
const PURE_EXPR_METHODS = new Set(
  'slice trim trimStart trimEnd toLowerCase toUpperCase startsWith endsWith includes indexOf lastIndexOf join concat toFixed padStart padEnd repeat charAt charCodeAt substring'.split(
    ' ',
  ),
)

const PURE_REF_UNWRAP_FNS = new Set(['unref', 'isRef', 'toValue'])

function isPureCall(node: CallExpression): boolean {
  const argsPure = node.arguments.every((a) =>
    isPureExpression(a.type === 'SpreadElement' ? a.argument : a),
  )
  if (!argsPure) return false
  if (node.callee.type === 'Identifier') return PURE_GLOBAL_FNS.has(node.callee.name)
  if (
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.property.type === 'Identifier'
  ) {
    const method = node.callee.property.name
    if (
      node.callee.object.type === 'Identifier' &&
      (PURE_STATIC_NS[node.callee.object.name]?.has(method) ||
        (node.callee.object.name === 'href' && method === 'locale'))
    ) {
      return true
    }
    return PURE_EXPR_METHODS.has(method) && isPureExpression(node.callee.object)
  }
  return false
}

export function isPureExpression(node: Node): boolean {
  switch (node.type) {
    case 'Literal':
    case 'Identifier':
    case 'ThisExpression':
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
      return true
    case 'CallExpression':
      return isPureCall(node)
    case 'TemplateLiteral':
      return node.expressions.every((expr) => isPureExpression(expr))
    case 'ArrayExpression':
      return node.elements.every(
        (el) => el === null || isPureExpression(el.type === 'SpreadElement' ? el.argument : el),
      )
    case 'ObjectExpression':
      return node.properties.every((prop) =>
        prop.type === 'SpreadElement'
          ? isPureExpression(prop.argument)
          : prop.kind === 'init' &&
            (!prop.computed || isPureExpression(prop.key)) &&
            isPureExpression(prop.value),
      )
    case 'UnaryExpression':
      return node.operator !== 'delete' && isPureExpression(node.argument)
    case 'BinaryExpression':
    case 'LogicalExpression':
      return isPureExpression(node.left) && isPureExpression(node.right)
    case 'ConditionalExpression':
      return (
        isPureExpression(node.test) &&
        isPureExpression(node.consequent) &&
        isPureExpression(node.alternate)
      )
    case 'MemberExpression':
      return isPureExpression(node.object) && (!node.computed || isPureExpression(node.property))
    case 'ChainExpression':
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
      return isPureExpression(node.expression)
    default:
      return false
  }
}

export function isBindingIdentifierPosition(parent: Node | null, key: string | null): boolean {
  if (!parent || !key) return false
  switch (parent.type) {
    case 'VariableDeclarator':
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ClassDeclaration':
    case 'ClassExpression':
      return key === 'id' || key === 'params'
    case 'ArrowFunctionExpression':
      return key === 'params'
    case 'RestElement':
      return key === 'argument'
    case 'CatchClause':
      return key === 'param'
    case 'AssignmentPattern':
      return key === 'left'
    case 'ArrayPattern':
      return key === 'elements'
    case 'ObjectPattern':
      return key === 'properties'
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
      return true
    default:
      return false
  }
}

export type ShadowCheck = (name: string) => boolean

export function isDirectRefValue(
  node: Node,
  refNames: ReadonlySet<string>,
  isShadowed: ShadowCheck,
): string | null {
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.object.type === 'Identifier' &&
    !isShadowed(node.object.name) &&
    refNames.has(node.object.name) &&
    node.property.type === 'Identifier' &&
    node.property.name === 'value'
  ) {
    return node.object.name
  }
  return null
}

export function getRootRefValueName(
  node: Node,
  refNames: ReadonlySet<string>,
  isShadowed: ShadowCheck,
): string | null {
  const direct = isDirectRefValue(node, refNames, isShadowed)
  if (direct) return direct
  if (node.type === 'MemberExpression')
    return getRootRefValueName(node.object, refNames, isShadowed)
  if (
    node.type === 'TSNonNullExpression' ||
    node.type === 'ParenthesizedExpression' ||
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'ChainExpression'
  ) {
    return getRootRefValueName(node.expression, refNames, isShadowed)
  }
  return null
}

/** Collect `ref.value` mutations inside assignment / for-in / for-of LHS targets (including destructuring). */
export function collectLhsRefWrites(
  target: Node,
  refNames: ReadonlySet<string>,
  isShadowed: ShadowCheck,
  out: Set<string>,
  scanSubtree?: (sub: Node) => void,
): void {
  const mutated = getRootRefValueName(target, refNames, isShadowed)
  if (mutated) {
    out.add(mutated)
    return
  }
  if (target.type === 'AssignmentPattern') {
    collectLhsRefWrites(target.left, refNames, isShadowed, out, scanSubtree)
    scanSubtree?.(target.right)
    return
  }
  if (target.type === 'ArrayPattern') {
    for (const el of target.elements) {
      if (el) collectLhsRefWrites(el, refNames, isShadowed, out, scanSubtree)
    }
    return
  }
  if (target.type === 'ObjectPattern') {
    for (const prop of target.properties) {
      if (prop.type === 'RestElement') {
        collectLhsRefWrites(prop.argument, refNames, isShadowed, out, scanSubtree)
      } else {
        if (prop.computed) scanSubtree?.(prop.key)
        collectLhsRefWrites(prop.value, refNames, isShadowed, out, scanSubtree)
      }
    }
    return
  }
  if (target.type === 'RestElement') {
    collectLhsRefWrites(target.argument, refNames, isShadowed, out, scanSubtree)
    return
  }
  scanSubtree?.(target)
}

export function collectRefMutationsAndEscapes(
  root: Node,
  refNames: ReadonlySet<string>,
  initialLocals: ReadonlySet<string>,
  out: Set<string>,
): void {
  const analysis = analyzeAstScope(root)

  const scan = (entry: Node, baseScope: AstScope): void => {
    const subAnalysis: AstScopeAnalysis = {
      globals: analysis.globals,
      rootScope: baseScope,
      scopeMap: analysis.scopeMap,
    }

    walkScopedRuntimeAst(
      entry,
      (node, parent, key, scope) => {
        if (node.type === 'ImportDeclaration' || isNonReferenceKeyPosition(parent, key)) {
          return false
        }

        const isShadowed: ShadowCheck = (name) => initialLocals.has(name) || scope.has(name)

        if (node.type === 'Identifier') {
          if (!isShadowed(node.name) && refNames.has(node.name)) {
            out.add(node.name)
          }
          return false
        }

        if (node.type === 'AssignmentExpression') {
          collectLhsRefWrites(node.left, refNames, isShadowed, out, (sub) => scan(sub, scope))
          scan(node.right, scope)
          return false
        }

        if (
          (node.type === 'ForOfStatement' || node.type === 'ForInStatement') &&
          node.left.type !== 'VariableDeclaration'
        ) {
          collectLhsRefWrites(node.left, refNames, isShadowed, out, (sub) => scan(sub, scope))
          scan(node.right, scope)
          scan(node.body, scope)
          return false
        }

        if (
          node.type === 'UpdateExpression' ||
          (node.type === 'UnaryExpression' && node.operator === 'delete')
        ) {
          const mutated = getRootRefValueName(node.argument, refNames, isShadowed)
          if (mutated) out.add(mutated)
          return undefined
        }

        if (node.type === 'CallExpression') {
          const firstArg = node.arguments[0]
          if (
            node.callee.type === 'Identifier' &&
            !isShadowed(node.callee.name) &&
            PURE_REF_UNWRAP_FNS.has(node.callee.name) &&
            node.arguments.length === 1 &&
            firstArg?.type === 'Identifier' &&
            refNames.has(firstArg.name) &&
            !isShadowed(firstArg.name)
          ) {
            return false
          }
          if (node.callee.type === 'MemberExpression') {
            const rootRef = getRootRefValueName(node.callee.object, refNames, isShadowed)
            if (rootRef) {
              const methodName =
                !node.callee.computed && node.callee.property.type === 'Identifier'
                  ? node.callee.property.name
                  : null
              if (!methodName || !REF_VALUE_READ_METHODS.has(methodName)) {
                out.add(rootRef)
              }
            }
          }
          return undefined
        }

        if (node.type === 'MemberExpression' && isDirectRefValue(node, refNames, isShadowed)) {
          return false
        }

        return undefined
      },
      subAnalysis,
    )
  }

  scan(root, analysis.rootScope)
}
