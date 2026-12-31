import type { CallExpression, Expression, Node, Statement } from 'oxc-parser'
import { getDynamicMountSpec } from '../../../compiler/dynamic-mount/types.js'
import { parseForDirective } from '../../../compiler/fallthrough/html-anchors.js'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { NODE_TYPES, type TemplateChildNode } from '../../../sfc/parse.js'
import {
  collectFreeIdentifiersFromNode,
  extractFreeIdentifiers,
  getStringLiteralValue,
  parseJsExpression,
  walkAst,
} from '../../../utils/ast.js'
import { toCamelCase } from '../../../utils/html.js'
import { buildForLocalVars, findForDirective } from '../dynamic-for.js'
import { PURE_STATIC_NS, REF_VALUE_READ_METHODS, isPureExpression } from './ast.js'

const PURE_CONSTRUCTORS = new Set(['Set', 'Map', 'RegExp'])
export const DISALLOWED_STATIC_MEMBER_PROPS = new Set(['__proto__', 'constructor', 'prototype'])

export function hasPureStaticAstOperations(
  node: Expression,
  knownStaticBindings: ReadonlySet<string>,
  pureGlobals: ReadonlySet<string>,
  pureCallableGlobals: ReadonlySet<string>,
): boolean {
  let pure = true
  walkAst(node, (cur) => {
    if (!pure) return false
    if (
      cur.type === 'AssignmentExpression' ||
      cur.type === 'UpdateExpression' ||
      cur.type === 'AwaitExpression' ||
      cur.type === 'YieldExpression' ||
      cur.type === 'ThisExpression' ||
      cur.type === 'ThrowStatement' ||
      cur.type === 'TryStatement' ||
      (cur.type === 'UnaryExpression' && cur.operator === 'delete')
    ) {
      pure = false
      return false
    }
    if (cur.type === 'MemberExpression') {
      const propName =
        !cur.computed && cur.property.type === 'Identifier'
          ? cur.property.name
          : cur.computed &&
              cur.property.type === 'Literal' &&
              typeof cur.property.value === 'string'
            ? cur.property.value
            : null
      if (propName !== null && DISALLOWED_STATIC_MEMBER_PROPS.has(propName)) {
        pure = false
        return false
      }
    }
    if (
      cur.type === 'NewExpression' &&
      (cur.callee.type !== 'Identifier' || !PURE_CONSTRUCTORS.has(cur.callee.name))
    ) {
      pure = false
      return false
    }
    if (cur.type === 'CallExpression') {
      if (cur.callee.type === 'Identifier') {
        if (
          !pureCallableGlobals.has(cur.callee.name) &&
          !knownStaticBindings.has(cur.callee.name)
        ) {
          pure = false
          return false
        }
      } else if (
        cur.callee.type === 'MemberExpression' &&
        !cur.callee.computed &&
        cur.callee.property.type === 'Identifier'
      ) {
        const method = cur.callee.property.name
        const obj = cur.callee.object
        if (obj.type === 'Identifier' && obj.name === 'href' && method === 'locale') {
          return undefined
        }
        const isGlobalNs =
          obj.type === 'Identifier' &&
          pureGlobals.has(obj.name) &&
          !knownStaticBindings.has(obj.name)
        if (
          isGlobalNs ? !PURE_STATIC_NS[obj.name]?.has(method) : !REF_VALUE_READ_METHODS.has(method)
        ) {
          pure = false
          return false
        }
      } else {
        pure = false
        return false
      }
    }
    return undefined
  })
  return pure
}

function extractPureGetterBody(node: Node): Expression | null {
  if (
    (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') ||
    node.params.length > 0 ||
    node.async
  ) {
    return null
  }
  if (!node.body) return null
  let bodyExpr: Expression | null = null
  if (node.body.type !== 'BlockStatement') {
    bodyExpr = node.body
  } else if (
    node.body.body.length === 1 &&
    node.body.body[0]!.type === 'ReturnStatement' &&
    node.body.body[0]!.argument
  ) {
    bodyExpr = node.body.body[0]!.argument
  }
  return bodyExpr && isPureExpression(bodyExpr) ? bodyExpr : null
}

/**
 * Compute the set of `computed` declarations whose getter is a pure side-effect-free expression
 * referencing only local `ref`s, other pure `computed`s, and known static values (fixpoint).
 */
export function computePureComputeds(
  analyzed: AnalyzedScript,
  refNames: ReadonlySet<string>,
  knownStaticIds: ReadonlySet<string>,
): Set<string> {
  const candidateDeps = new Map<string, Set<string>>()
  for (const [name, def] of analyzed.computeds) {
    let getterAst: Expression
    try {
      getterAst = parseJsExpression(def.getterExpr).expr
    } catch {
      continue
    }
    const bodyExpr = extractPureGetterBody(getterAst)
    if (!bodyExpr) continue
    const ids = collectFreeIdentifiersFromNode(bodyExpr)
    candidateDeps.set(name, ids)
  }

  const pure = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const [name, ids] of candidateDeps) {
      if (pure.has(name)) continue
      const allSafe = [...ids].every(
        (id) => refNames.has(id) || pure.has(id) || knownStaticIds.has(id),
      )
      if (allSafe) {
        pure.add(name)
        changed = true
      }
    }
  }
  return pure
}

export function walkTemplateNodeExpressions(
  nodes: readonly TemplateChildNode[],
  localVars: ReadonlySet<string>,
  onExpr: (raw: string, scopeLocals: ReadonlySet<string>, directiveName?: string) => void,
  includeEvents: boolean,
): void {
  for (const node of nodes) {
    if (node.type === NODE_TYPES.INTERPOLATION) {
      onExpr(node.content.content.trim(), localVars)
    } else if (node.type === NODE_TYPES.ELEMENT) {
      if (node.isVPre) continue
      const forDir = findForDirective(node)
      let childLocals = localVars
      if (forDir) {
        try {
          const parsed = parseForDirective(forDir, '<v-for>')
          onExpr(parsed.sourceExpr, localVars, 'for')
          childLocals = buildForLocalVars(
            localVars,
            parsed.valuePattern,
            parsed.indexVar,
            parsed.keyVar,
          )
        } catch {
          if (forDir.exp) onExpr(forDir.exp.content.trim(), localVars, 'for')
        }
      }
      for (const prop of node.props) {
        if (prop.type !== NODE_TYPES.DIRECTIVE || prop.name === 'for') continue
        if (!includeEvents && prop.name === 'on') continue
        const isCond = prop.name === 'if' || prop.name === 'else-if' || prop.name === 'else'
        const scope = isCond ? localVars : childLocals
        if (prop.exp) {
          onExpr(prop.exp.content.trim(), scope, prop.name)
        } else if (prop.name === 'bind' && prop.arg && prop.arg.content !== 'key') {
          const shorthand = toCamelCase(prop.arg.content)
          if (shorthand) onExpr(shorthand, scope, 'bind')
        }
      }
      const mountSpec = getDynamicMountSpec(node)
      if (mountSpec) {
        for (const rp of mountSpec.runtimeProps) {
          if (rp.isDynamic) onExpr(rp.rawExpr, childLocals, rp.isModel ? 'model' : 'bind')
        }
        for (const cb of mountSpec.eventCallbacks) {
          if (cb.isModel) onExpr(cb.rawHandlerExpr, childLocals, 'model')
          else if (includeEvents) onExpr(cb.rawHandlerExpr, childLocals, 'on')
        }
        for (const prop of mountSpec.fallthroughProps) {
          if (prop.type !== NODE_TYPES.DIRECTIVE) continue
          if (!includeEvents && prop.name === 'on') continue
          if (prop.exp) onExpr(prop.exp.content.trim(), childLocals, prop.name)
        }
      }
      walkTemplateNodeExpressions(node.children, childLocals, onExpr, includeEvents)
    }
  }
}

export function collectTemplateNodesIds(
  nodes: readonly TemplateChildNode[],
  out: Set<string>,
  localVars: ReadonlySet<string>,
): void {
  walkTemplateNodeExpressions(
    nodes,
    localVars,
    (raw, scope) => {
      for (const id of extractFreeIdentifiers(raw)) {
        if (!scope.has(id)) out.add(id)
      }
    },
    true,
  )
}

function resolveWatchSourceRefs(
  sourceNode: Node,
  refNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
  pureComputeds: ReadonlySet<string>,
  knownStaticIds: ReadonlySet<string>,
): Set<string> | null {
  if (sourceNode.type === 'Identifier') {
    if (refNames.has(sourceNode.name)) return new Set([sourceNode.name])
    if (pureComputeds.has(sourceNode.name)) {
      const deps = computedRefDeps.get(sourceNode.name)
      return deps && deps.size > 0 ? new Set(deps) : null
    }
    return null
  }
  if (sourceNode.type === 'ArrayExpression') {
    const out = new Set<string>()
    for (const el of sourceNode.elements) {
      if (!el || el.type === 'SpreadElement') return null
      const sub = resolveWatchSourceRefs(
        el,
        refNames,
        computedRefDeps,
        pureComputeds,
        knownStaticIds,
      )
      if (!sub) return null
      for (const r of sub) out.add(r)
    }
    return out.size > 0 ? out : null
  }
  const bodyExpr = extractPureGetterBody(sourceNode)
  if (!bodyExpr) return null
  const ids = collectFreeIdentifiersFromNode(bodyExpr)
  const out = new Set<string>()
  for (const id of ids) {
    if (refNames.has(id)) out.add(id)
    else if (pureComputeds.has(id)) {
      for (const r of computedRefDeps.get(id) ?? []) out.add(r)
    } else if (!knownStaticIds.has(id)) {
      return null
    }
  }
  return out.size > 0 ? out : null
}

export function isLazyWatchCall(
  stmt: Statement,
  refNames: ReadonlySet<string>,
  computedRefDeps: ReadonlyMap<string, ReadonlySet<string>>,
  pureComputeds: ReadonlySet<string>,
  knownStaticIds: ReadonlySet<string>,
): Set<string> | null {
  if (stmt.type !== 'ExpressionStatement' || stmt.expression.type !== 'CallExpression') return null
  const call: CallExpression = stmt.expression
  if (call.callee.type !== 'Identifier' || call.callee.name !== 'watch') return null
  if (call.arguments.length < 2 || call.arguments.length > 3) return null

  if (!isPureExpression(call.arguments[1]!)) return null

  const optsArg = call.arguments[2]
  if (optsArg) {
    if (optsArg.type !== 'ObjectExpression') return null
    for (const prop of optsArg.properties) {
      if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') return null
      if (!isPureExpression(prop.value)) return null
      const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
      if (key === null) return null
      if (key === 'immediate' && !(prop.value.type === 'Literal' && prop.value.value === false)) {
        return null
      }
    }
  }
  return resolveWatchSourceRefs(
    call.arguments[0]!,
    refNames,
    computedRefDeps,
    pureComputeds,
    knownStaticIds,
  )
}
