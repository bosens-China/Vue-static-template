import type { Node } from 'oxc-parser'
import type { AstScope } from '../../../utils/ast.js'
import { applyPatches } from '../../../utils/expr.js'

export interface TextPatch {
  start: number
  end: number
  replacement: string
}

export function tryRewriteComposableMemberChain(params: {
  node: Node
  expr: string
  shift: number
  unrefFn: string
  scope: AstScope
  isBoundLocally: (name: string) => boolean
  propSignalMap?: ReadonlyMap<string, string>
  objectVars: ReadonlySet<string>
  walkSubtree: (rootNode: Node, targetPatches: TextPatch[], startScope: AstScope) => void
}): string | null {
  const {
    node,
    expr,
    shift,
    unrefFn,
    scope,
    isBoundLocally,
    propSignalMap,
    objectVars,
    walkSubtree,
  } = params
  const segments: Array<{ computed: boolean; optional: boolean; property: Node }> = []
  let cur: Node = node
  while (cur.type === 'MemberExpression') {
    if (cur.property.type === 'PrivateIdentifier') return null
    if (!cur.computed && cur.property.type !== 'Identifier') return null
    segments.push({ computed: cur.computed, optional: cur.optional, property: cur.property })
    cur = cur.object
  }
  if (
    cur.type !== 'Identifier' ||
    isBoundLocally(cur.name) ||
    propSignalMap?.has(cur.name) ||
    !objectVars.has(cur.name)
  ) {
    return null
  }
  segments.reverse()
  let acc = `${unrefFn}(${cur.name})`
  let seenOptional = false
  for (const seg of segments) {
    if (seg.optional) seenOptional = true
    if (seg.computed) {
      const pPatches: TextPatch[] = []
      walkSubtree(seg.property, pPatches, scope)
      const pStart = seg.property.start - shift
      const pEnd = seg.property.end - shift
      const propCode = applyPatches(
        expr.slice(pStart, pEnd),
        pPatches.map((p) => ({
          start: p.start - pStart,
          end: p.end - pStart,
          replacement: p.replacement,
        })),
      )
      acc = `${unrefFn}(${acc}${seenOptional ? '?.' : ''}[${propCode}])`
    } else {
      const propName = (seg.property as { name: string }).name
      acc = `${unrefFn}(${acc}${seenOptional ? '?.' : '.'}${propName})`
    }
  }
  return acc
}
