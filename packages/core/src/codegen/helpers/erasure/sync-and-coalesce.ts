import type { CallExpression, Node, Statement } from 'oxc-parser'
import type { AnalyzedScript } from '../../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../../sfc/parse.js'
import {
  type AstScopeAnalysis,
  analyzeAstScope,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  walkScopedRuntimeAst,
} from '../../../utils/ast.js'
import {
  PURE_GLOBAL_FNS,
  REF_VALUE_READ_METHODS,
  collectLhsRefWrites,
  getRootRefValueName,
  isDirectRefValue,
  isPureExpression,
  type ShadowCheck,
} from '../pruning/ast.js'

const ASYNC_ONLY_REGISTRARS = new Set([
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'queueMicrotask',
  'addEventListener',
  'removeEventListener',
])

function isAsyncRegistrarCall(call: CallExpression): boolean {
  if (call.callee.type === 'Identifier') return ASYNC_ONLY_REGISTRARS.has(call.callee.name)
  if (
    call.callee.type === 'MemberExpression' &&
    !call.callee.computed &&
    call.callee.property.type === 'Identifier'
  ) {
    return ASYNC_ONLY_REGISTRARS.has(call.callee.property.name)
  }
  return false
}

function isImmediateWatchCall(call: CallExpression): boolean {
  if (call.callee.type !== 'Identifier' || call.callee.name !== 'watch') return false
  const opts = call.arguments[2]
  if (!opts || opts.type !== 'ObjectExpression') return false
  for (const prop of opts.properties) {
    if (prop.type !== 'Property' || prop.computed || prop.kind !== 'init') return true
    const key = prop.key.type === 'Identifier' ? prop.key.name : getStringLiteralValue(prop.key)
    if (key === 'immediate' && !(prop.value.type === 'Literal' && prop.value.value === false)) {
      return true
    }
  }
  return false
}

function getRootAliasOrRef(
  node: Node,
  refNames: ReadonlySet<string>,
  aliasToRef: ReadonlyMap<string, string>,
  isShadowed: ShadowCheck,
): string | null {
  const fromRef = getRootRefValueName(node, refNames, isShadowed)
  if (fromRef) return fromRef
  let cur: Node = node
  while (
    cur.type === 'MemberExpression' ||
    cur.type === 'ChainExpression' ||
    cur.type === 'ParenthesizedExpression' ||
    cur.type === 'TSNonNullExpression' ||
    cur.type === 'TSAsExpression' ||
    cur.type === 'TSSatisfiesExpression'
  ) {
    cur = cur.type === 'MemberExpression' ? cur.object : cur.expression
  }
  if (cur.type === 'Identifier' && !isShadowed(cur.name)) {
    return aliasToRef.get(cur.name) ?? null
  }
  return null
}

/**
 * Item 05: Detect refs whose values are synchronously mutated by top-level browser
 * statements between `ref()` declaration and DOM `effect()` registration.
 */
export function detectTopLevelMutatedRefs(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
): { mutatedRefs: Set<string>; anyUnknownMutation: boolean } {
  const mutatedRefs = new Set<string>()
  if (!sfc.scriptAst || analyzed.refs.size === 0 || analyzed.browserStatementIndices.size === 0) {
    return { mutatedRefs, anyUnknownMutation: false }
  }

  const refNames = new Set(analyzed.refs.keys())
  const refStmtIndices = new Set([...analyzed.refs.values()].map((r) => r.statementIndex))
  const computedStmtIndices = new Set([...analyzed.computeds.values()].map((c) => c.statementIndex))
  const tplRefStmtIndices = new Set(
    [...analyzed.templateRefs.values()].map((t) => t.statementIndex),
  )

  const analysis = analyzeAstScope(sfc.scriptAst)
  const rootScope = analysis.rootScope
  const body = sfc.scriptAst.body

  // Track top-level aliases (`const list = items.value` or `const other = count`)
  const aliasToRef = new Map<string, string>()
  const localFunctions = new Map<string, Node>()

  for (const idx of analyzed.browserStatementIndices) {
    const stmt = body[idx]
    if (!stmt) continue
    if (stmt.type === 'FunctionDeclaration' && stmt.id && stmt.body) {
      localFunctions.set(stmt.id.name, stmt.body)
    } else if (stmt.type === 'VariableDeclaration' && !refStmtIndices.has(idx)) {
      for (const decl of stmt.declarations) {
        if (decl.id.type !== 'Identifier' || !decl.init) continue
        if (
          (decl.init.type === 'ArrowFunctionExpression' ||
            decl.init.type === 'FunctionExpression') &&
          decl.init.body
        ) {
          localFunctions.set(decl.id.name, decl.init.body)
        } else if (decl.init.type === 'Identifier' && refNames.has(decl.init.name)) {
          aliasToRef.set(decl.id.name, decl.init.name)
        } else {
          const fromVal = getRootRefValueName(decl.init, refNames, () => false)
          if (fromVal) aliasToRef.set(decl.id.name, fromVal)
        }
      }
    }
  }

  const visitedFns = new Set<string>()
  const scanDirectWrites = (entry: Node): void => {
    walkScopedRuntimeAst(
      entry,
      (node, parent, key, scope) => {
        if (isNonReferenceKeyPosition(parent, key)) return false
        if (
          node !== entry &&
          (node.type === 'FunctionDeclaration' ||
            node.type === 'FunctionExpression' ||
            node.type === 'ArrowFunctionExpression')
        ) {
          // Only descend into synchronous IIFEs or sync effect/watchEffect callbacks (handled at CallExpression)
          return false
        }

        const isShadowed: ShadowCheck = (name) => {
          const owner = scope.find_owner(name)
          return owner !== null && owner !== rootScope
        }

        if (node.type === 'AssignmentExpression') {
          collectLhsRefWrites(node.left, refNames, isShadowed, mutatedRefs)
          const viaAlias = getRootAliasOrRef(node.left, refNames, aliasToRef, isShadowed)
          if (viaAlias) mutatedRefs.add(viaAlias)
          return undefined
        }

        if (
          (node.type === 'ForOfStatement' || node.type === 'ForInStatement') &&
          node.left.type !== 'VariableDeclaration'
        ) {
          collectLhsRefWrites(node.left, refNames, isShadowed, mutatedRefs)
          const viaAlias = getRootAliasOrRef(node.left, refNames, aliasToRef, isShadowed)
          if (viaAlias) mutatedRefs.add(viaAlias)
          return undefined
        }

        if (
          node.type === 'UpdateExpression' ||
          (node.type === 'UnaryExpression' && node.operator === 'delete')
        ) {
          const target = getRootAliasOrRef(node.argument, refNames, aliasToRef, isShadowed)
          if (target) mutatedRefs.add(target)
          return undefined
        }

        if (node.type === 'CallExpression') {
          if (isAsyncRegistrarCall(node)) return false

          // Synchronous IIFE `(() => { items.value = ... })()`
          if (
            node.callee.type === 'ArrowFunctionExpression' ||
            node.callee.type === 'FunctionExpression'
          ) {
            if (node.callee.body) scanDirectWrites(node.callee.body)
            return false
          }

          if (node.callee.type === 'Identifier' && !isShadowed(node.callee.name)) {
            const fnName = node.callee.name
            if (fnName === 'watchEffect' || fnName === 'effect') {
              const cb = node.arguments[0]
              if (
                cb &&
                (cb.type === 'ArrowFunctionExpression' || cb.type === 'FunctionExpression') &&
                cb.body
              ) {
                scanDirectWrites(cb.body)
              }
              return false
            }
            if (fnName === 'watch') {
              if (isImmediateWatchCall(node)) {
                const cb = node.arguments[1]
                if (
                  cb &&
                  (cb.type === 'ArrowFunctionExpression' || cb.type === 'FunctionExpression') &&
                  cb.body
                ) {
                  scanDirectWrites(cb.body)
                }
              }
              return false
            }
            const localBody = localFunctions.get(fnName)
            if (localBody && !visitedFns.has(fnName)) {
              visitedFns.add(fnName)
              scanDirectWrites(localBody)
            }
          }

          if (node.callee.type === 'MemberExpression') {
            const target = getRootAliasOrRef(node.callee.object, refNames, aliasToRef, isShadowed)
            if (target) {
              const method =
                !node.callee.computed && node.callee.property.type === 'Identifier'
                  ? node.callee.property.name
                  : null
              if (!method || !REF_VALUE_READ_METHODS.has(method)) {
                mutatedRefs.add(target)
              }
            }
          }
        }
        return undefined
      },
      analysis,
    )
  }

  for (const idx of analyzed.browserStatementIndices) {
    if (refStmtIndices.has(idx) || computedStmtIndices.has(idx) || tplRefStmtIndices.has(idx)) {
      continue
    }
    const stmt = body[idx]
    if (!stmt || stmt.type === 'ImportDeclaration' || stmt.type === 'FunctionDeclaration') continue
    if (stmt.type === 'VariableDeclaration') {
      const allFnOrPure = stmt.declarations.every(
        (d) =>
          !d.init ||
          d.init.type === 'ArrowFunctionExpression' ||
          d.init.type === 'FunctionExpression' ||
          isPureExpression(d.init),
      )
      if (allFnOrPure) continue
    }
    scanDirectWrites(stmt)
  }

  return { mutatedRefs, anyUnknownMutation: false }
}

/**
 * Item 09: Determine whether a synchronous statement in local-erasure mode is a pure
 * local write/assignment statement with zero DOM reads, zero impure calls, and zero
 * control-flow exits/throws, allowing consecutive writes to coalesce `updateXxx()` calls.
 */
export function isCoalesceableWriteStatement(
  stmt: Statement,
  refNames: ReadonlySet<string>,
  templateRefNames: ReadonlySet<string>,
  scopeAnalysis: AstScopeAnalysis,
): boolean {
  if (stmt.type !== 'ExpressionStatement') return false
  const expr = stmt.expression
  if (expr.type !== 'AssignmentExpression' && expr.type !== 'UpdateExpression') return false

  const rootScope = scopeAnalysis.rootScope
  let safe = true

  walkScopedRuntimeAst(
    stmt,
    (node, parent, key, scope) => {
      if (!safe) return false
      if (isNonReferenceKeyPosition(parent, key)) return false
      const isShadowed = (name: string): boolean => {
        const owner = scope.find_owner(name)
        return owner !== null && owner !== rootScope
      }

      if (
        node.type === 'AwaitExpression' ||
        node.type === 'YieldExpression' ||
        node.type === 'NewExpression'
      ) {
        safe = false
        return false
      }
      if (node.type === 'CallExpression') {
        if (node.callee.type !== 'Identifier' || !PURE_GLOBAL_FNS.has(node.callee.name)) {
          safe = false
          return false
        }
      }
      if (node.type === 'Identifier' && !isShadowed(node.name)) {
        if (
          node.name === 'document' ||
          node.name === 'window' ||
          node.name === 'globalThis' ||
          templateRefNames.has(node.name)
        ) {
          safe = false
          return false
        }
      }
      if (
        node.type === 'MemberExpression' &&
        !isDirectRefValue(node, refNames, isShadowed) &&
        !(!node.computed && node.property.type === 'Identifier' && node.property.name === 'length')
      ) {
        safe = false
        return false
      }
      return undefined
    },
    scopeAnalysis,
  )

  return safe
}
