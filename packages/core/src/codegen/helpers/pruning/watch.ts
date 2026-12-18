import type { CallExpression, Expression, Node, Statement } from 'oxc-parser'
import { parseForExpression } from '../../../compiler/render-helpers.js'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import { NODE_TYPES, type TemplateChildNode } from '../../../sfc/parse.js'
import {
  extractFreeIdentifiers,
  getStringLiteralValue,
  parseJsExpression,
} from '../../../utils/ast.js'
import { toCamelCase } from '../../../utils/html.js'
import { buildForLocalVars, findForDirective } from '../dynamic-for.js'
import { collectFreeIdsFromNode, isPureExpression } from './ast.js'

const EMPTY_SET: ReadonlySet<string> = new Set()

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
    const ids = new Set<string>()
    collectFreeIdsFromNode(bodyExpr, EMPTY_SET, ids)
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

export function collectTemplateNodesIds(
  nodes: TemplateChildNode[],
  out: Set<string>,
  localVars: ReadonlySet<string>,
): void {
  for (const node of nodes) {
    if (node.type === NODE_TYPES.INTERPOLATION) {
      for (const id of extractFreeIdentifiers(node.content.content.trim())) {
        if (!localVars.has(id)) out.add(id)
      }
    } else if (node.type === NODE_TYPES.ELEMENT) {
      const forDir = findForDirective(node)
      let childLocals = localVars
      if (forDir?.exp) {
        const raw = forDir.exp.content.trim()
        try {
          const parsed = parseForExpression(raw, '<v-for>', forDir.loc.start.line)
          for (const id of extractFreeIdentifiers(parsed.sourceExpr)) {
            if (!localVars.has(id)) out.add(id)
          }
          childLocals = buildForLocalVars(
            localVars,
            parsed.valuePattern,
            parsed.indexVar,
            parsed.keyVar,
          )
        } catch {
          for (const id of extractFreeIdentifiers(raw)) if (!localVars.has(id)) out.add(id)
        }
      }
      for (const prop of node.props) {
        if (prop.type !== NODE_TYPES.DIRECTIVE || prop.name === 'for') continue
        const isCond = prop.name === 'if' || prop.name === 'else-if' || prop.name === 'else'
        const scope = isCond ? localVars : childLocals
        if (prop.exp) {
          for (const id of extractFreeIdentifiers(prop.exp.content.trim())) {
            if (!scope.has(id)) out.add(id)
          }
        } else if (prop.name === 'bind' && prop.arg && prop.arg.content !== 'key') {
          const shorthand = toCamelCase(prop.arg.content)
          if (shorthand && !scope.has(shorthand)) out.add(shorthand)
        }
      }
      collectTemplateNodesIds(node.children, out, childLocals)
    }
  }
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
  const ids = new Set<string>()
  collectFreeIdsFromNode(bodyExpr, EMPTY_SET, ids)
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

  // Callback argument itself must evaluate without top-level side effects (e.g. not `watch(r, createCb())`)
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
