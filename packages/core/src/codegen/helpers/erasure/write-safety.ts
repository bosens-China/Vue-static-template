import type { Expression, Node } from 'oxc-parser'
import { NODE_TYPES, type TemplateChildNode } from '../../../sfc/parse.js'
import {
  type AstScope,
  analyzeAstScope,
  extractFreeIdentifiers,
  isAstNode,
  isNonReferenceKeyPosition,
  parseJsExpression,
  walkAst,
  walkScopedRuntimeAst,
} from '../../../utils/ast.js'
import { isBindingIdentifierPosition } from '../../../utils/expr.js'
import { buildForLocalVars, findForDirective } from '../dynamic-for.js'
import { PURE_GLOBAL_FNS } from '../pruning/ast.js'
import { walkTemplateNodeExpressions } from '../pruning/watch.js'
import { PRIMITIVE_READ_METHODS, PRIMITIVE_READ_PROPS } from './primitive-check.js'

function isFunctionNode(node: Node): boolean {
  return (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  )
}

export function subtreeHasExitOrImpureCall(root: Node): boolean {
  let unsafe = false
  walkAst(root, (node) => {
    if (unsafe || isFunctionNode(node)) return false
    if (
      node.type === 'ReturnStatement' ||
      node.type === 'ThrowStatement' ||
      node.type === 'BreakStatement' ||
      node.type === 'ContinueStatement' ||
      node.type === 'YieldExpression' ||
      node.type === 'AwaitExpression'
    ) {
      unsafe = true
      return false
    }
    if (node.type === 'CallExpression') {
      if (node.callee.type !== 'Identifier' || !PURE_GLOBAL_FNS.has(node.callee.name)) {
        unsafe = true
        return false
      }
    }
    return undefined
  })
  return unsafe
}

function expressionHasImpureCallOrDomRead(
  exprRoot: Node,
  excludeNode: Node,
  templateRefNames: ReadonlySet<string>,
  isShadowed: (name: string) => boolean,
): boolean {
  let bad = false
  walkAst(exprRoot, (node) => {
    if (bad || node === excludeNode || isFunctionNode(node)) return false
    if (node.type === 'AwaitExpression' || node.type === 'YieldExpression') {
      bad = true
      return false
    }
    if (node.type === 'CallExpression') {
      if (node.callee.type !== 'Identifier' || !PURE_GLOBAL_FNS.has(node.callee.name)) {
        bad = true
        return false
      }
    }
    if (node.type === 'Identifier' && !isShadowed(node.name)) {
      if (node.name === 'document' || node.name === 'window' || templateRefNames.has(node.name)) {
        bad = true
        return false
      }
    }
    return undefined
  })
  return bad
}

export function isSafeRefWritePosition(
  writeNode: Node,
  ancestors: readonly Node[],
  templateRefNames: ReadonlySet<string>,
  isShadowed: (name: string) => boolean,
): boolean {
  for (let i = ancestors.length - 2; i >= 0; i--) {
    const anc = ancestors[i]!
    const child = ancestors[i + 1]!
    if (isFunctionNode(anc)) break
    if (anc.type === 'TryStatement' && child === anc.block) return false
    if (anc.type === 'IfStatement' && child === anc.test) {
      if (
        subtreeHasExitOrImpureCall(anc.consequent) ||
        (anc.alternate && subtreeHasExitOrImpureCall(anc.alternate))
      ) {
        return false
      }
    }
    if ((anc.type === 'WhileStatement' || anc.type === 'DoWhileStatement') && child === anc.test) {
      if (subtreeHasExitOrImpureCall(anc.body)) return false
    }
    if (
      anc.type === 'ForStatement' &&
      (child === anc.init || child === anc.test || child === anc.update)
    ) {
      if (subtreeHasExitOrImpureCall(anc.body)) return false
    }
    if (anc.type === 'SwitchStatement' && child === anc.discriminant) return false
    if (anc.type === 'SwitchCase' && child === anc.test) return false
    if (
      anc.type === 'CallExpression' ||
      anc.type === 'NewExpression' ||
      anc.type === 'AwaitExpression' ||
      anc.type === 'YieldExpression' ||
      anc.type === 'ThrowStatement'
    ) {
      return false
    }
    if (
      (anc.type === 'SequenceExpression' ||
        anc.type === 'LogicalExpression' ||
        anc.type === 'ConditionalExpression' ||
        anc.type === 'BinaryExpression' ||
        anc.type === 'TemplateLiteral' ||
        anc.type === 'ArrayExpression' ||
        anc.type === 'ObjectExpression' ||
        anc.type === 'Property' ||
        anc.type === 'MemberExpression' ||
        anc.type === 'VariableDeclarator' ||
        anc.type === 'AssignmentExpression' ||
        anc.type === 'ReturnStatement') &&
      expressionHasImpureCallOrDomRead(anc, writeNode, templateRefNames, isShadowed)
    ) {
      return false
    }
  }
  return true
}

export function resolveNearestScope(
  ancestors: readonly Node[],
  analysis: ReturnType<typeof analyzeAstScope>,
): AstScope {
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const found = analysis.scopeMap.get(ancestors[i]!)
    if (found) return found
  }
  return analysis.rootScope
}

export function walkRuntimeAstWithAncestors(
  root: Node,
  stack: Node[],
  visitor: (node: Node, parent: Node | null, key: string | null) => boolean | void,
  parent: Node | null = null,
  key: string | null = null,
): void {
  if (
    root.type.startsWith('TS') &&
    root.type !== 'TSAsExpression' &&
    root.type !== 'TSSatisfiesExpression' &&
    root.type !== 'TSNonNullExpression' &&
    root.type !== 'TSTypeAssertion' &&
    root.type !== 'TSInstantiationExpression'
  ) {
    return
  }
  stack.push(root)
  const res = visitor(root, parent, key)
  if (res !== false) {
    for (const [k, v] of Object.entries(root)) {
      if (
        k === 'start' ||
        k === 'end' ||
        k === 'loc' ||
        k === 'typeAnnotation' ||
        k === 'typeArguments' ||
        k === 'typeParameters' ||
        k === 'returnType' ||
        k === 'implements'
      ) {
        continue
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (isAstNode(item)) walkRuntimeAstWithAncestors(item, stack, visitor, root, k)
        }
      } else if (isAstNode(v)) {
        walkRuntimeAstWithAncestors(v, stack, visitor, root, k)
      }
    }
  }
  stack.pop()
}

export function doesRefValueEscape(ancestors: readonly Node[]): boolean {
  let cur = ancestors[ancestors.length - 1]
  if (!cur) return false
  for (let i = ancestors.length - 2; i >= 0; i--) {
    const anc = ancestors[i]!
    if (
      anc.type === 'ParenthesizedExpression' ||
      anc.type === 'TSAsExpression' ||
      anc.type === 'TSSatisfiesExpression' ||
      anc.type === 'TSNonNullExpression' ||
      anc.type === 'TSTypeAssertion' ||
      anc.type === 'TSInstantiationExpression' ||
      anc.type === 'ChainExpression' ||
      anc.type === 'LogicalExpression'
    ) {
      cur = anc
      continue
    }
    if (anc.type === 'ConditionalExpression') {
      if (cur === anc.consequent || cur === anc.alternate) {
        cur = anc
        continue
      }
      return false
    }
    if (anc.type === 'SequenceExpression') {
      if (cur === anc.expressions[anc.expressions.length - 1]) {
        cur = anc
        continue
      }
      return false
    }
    if (anc.type === 'VariableDeclarator' && cur === anc.init) return true
    if (anc.type === 'AssignmentExpression' && cur === anc.right) return true
    if (anc.type === 'ReturnStatement') return true
    if (anc.type === 'ArrowFunctionExpression' && cur === anc.body) return true
    if (anc.type === 'Property' && cur === anc.value) return true
    if (anc.type === 'ArrayExpression' || anc.type === 'SpreadElement') return true
    if (anc.type === 'NewExpression') return true
    if ((anc.type === 'ForOfStatement' || anc.type === 'ForInStatement') && cur === anc.right) {
      return true
    }
    if (anc.type === 'YieldExpression' || anc.type === 'AwaitExpression') return true
    if (anc.type === 'CallExpression') {
      return (
        cur === anc.callee ||
        anc.callee.type !== 'Identifier' ||
        !PURE_GLOBAL_FNS.has(anc.callee.name)
      )
    }
    return false
  }
  return false
}

export function findTemplateNonScalarRefUsage(
  nodes: readonly TemplateChildNode[],
  uncertainRefs: ReadonlySet<string>,
): string | null {
  if (uncertainRefs.size === 0) return null
  let hitRef: string | null = null

  const checkRawExpr = (raw: string, scopeLocals: ReadonlySet<string>, dirName?: string): void => {
    if (hitRef) return
    if (dirName === 'for') {
      for (const id of extractFreeIdentifiers(raw)) {
        if (!scopeLocals.has(id) && uncertainRefs.has(id)) {
          hitRef = id
          return
        }
      }
    }
    let parsed: { expr: Expression }
    try {
      parsed = parseJsExpression(raw)
    } catch {
      return
    }
    const analysis = analyzeAstScope(parsed.expr)
    walkScopedRuntimeAst(
      parsed.expr,
      (node, parent, key, scope) => {
        if (hitRef || node.type !== 'Identifier') return hitRef ? false : undefined
        if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
          return false
        }
        if (scopeLocals.has(node.name) || scope.find_owner(node.name) !== null) return false
        if (!uncertainRefs.has(node.name)) return false

        if (parent?.type === 'MemberExpression' && key === 'object') {
          const propName =
            !parent.computed && parent.property.type === 'Identifier' ? parent.property.name : null
          if (
            propName &&
            (PRIMITIVE_READ_PROPS.has(propName) || PRIMITIVE_READ_METHODS.has(propName))
          ) {
            return false
          }
          hitRef = node.name
          return false
        }
        if (parent?.type === 'CallExpression') {
          if (
            key === 'callee' ||
            parent.callee.type !== 'Identifier' ||
            !PURE_GLOBAL_FNS.has(parent.callee.name)
          ) {
            hitRef = node.name
          }
        }
        return false
      },
      analysis,
    )
  }

  walkTemplateNodeExpressions(nodes, new Set(), checkRawExpr, true)

  const checkNestedFor = (
    list: readonly TemplateChildNode[],
    locals: ReadonlySet<string>,
  ): void => {
    for (const n of list) {
      if (hitRef || n.type !== NODE_TYPES.ELEMENT) continue
      const forDir = findForDirective(n)
      let nextLocals = locals
      if (forDir?.exp) {
        const raw = forDir.exp.content
        const inMatch = /\s+(?:in|of)\s+([\s\S]+)$/.exec(raw)
        if (inMatch?.[1]) {
          for (const id of extractFreeIdentifiers(inMatch[1])) {
            if (!locals.has(id) && uncertainRefs.has(id)) {
              hitRef = id
              return
            }
          }
        }
        nextLocals = buildForLocalVars(locals, raw.split(/\s+(?:in|of)\s+/)[0] ?? '', null, null)
      }
      if (n.children.length > 0) checkNestedFor(n.children, nextLocals)
    }
  }
  checkNestedFor(nodes, new Set())

  return hitRef
}

export function checkTemplateNonScalarRefUsage(
  nodes: readonly TemplateChildNode[],
  uncertainRefs: ReadonlySet<string>,
): boolean {
  return findTemplateNonScalarRefUsage(nodes, uncertainRefs) !== null
}
