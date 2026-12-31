import type { Expression } from 'oxc-parser'
import { collectPropDerivedNames } from '../../compiler/render-helpers.js'
import { collectExcludedLocaleStaticNames } from '../../compiler/routing/i18n-lift.js'
import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import type { PageI18nConfig } from '../../types.js'
import { collectFreeIdentifiersFromNode, parseJsExpression } from '../../utils/ast.js'
import { evaluateStaticExpression, isPureStaticExpression } from '../../utils/expr.js'

function isTrivialLiteral(node: Expression): boolean {
  if (node.type === 'Literal') return true
  if (node.type === 'Identifier' && node.name === 'undefined') return true
  if (
    node.type === 'UnaryExpression' &&
    (node.operator === '-' || node.operator === '+') &&
    node.argument.type === 'Literal'
  ) {
    return true
  }
  return false
}

function serializeFoldedValue(val: unknown): string | null {
  if (val === undefined) return 'undefined'
  if (val === null || typeof val === 'boolean' || typeof val === 'string') {
    return JSON.stringify(val)
  }
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN'
    if (val === Infinity) return 'Infinity'
    if (val === -Infinity) return '-Infinity'
    return JSON.stringify(val)
  }
  return null
}

/**
 * Compute compile-time folded literals for `ref(staticExpr)` initializers (DF-06),
 * so e.g. `ref(ITEMS.length)` emits `18` instead of pulling the entire `ITEMS` catalog into client JS.
 */
export function computeFoldedRefInits(
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  excludedStaticNames: ReadonlySet<string>,
  filePath: string,
): Map<string, string> {
  const folded = new Map<string, string>()
  if (analyzed.refs.size === 0) return folded

  const propNames = new Set(analyzed.props.map((p) => p.localName))
  const blocked = new Set<string>([
    ...analyzed.reactiveVarNames,
    ...excludedStaticNames,
    ...propNames,
  ])

  const knownStatic = new Set<string>()
  for (const key of Object.keys(staticScope)) {
    if (!blocked.has(key)) {
      knownStatic.add(key)
    }
  }
  if (knownStatic.size === 0) return folded

  for (const [refName, refDef] of analyzed.refs) {
    const raw = refDef.initExpr.trim()
    if (!raw || raw === 'undefined') continue
    let exprAst: Expression
    try {
      exprAst = parseJsExpression(raw).expr
    } catch {
      continue
    }
    if (isTrivialLiteral(exprAst)) continue
    if (!isPureStaticExpression(exprAst, knownStatic, blocked)) continue

    try {
      const evaluated = evaluateStaticExpression(raw, staticScope, filePath)
      const literal = serializeFoldedValue(evaluated)
      if (literal !== null) {
        folded.set(refName, literal)
      }
    } catch {
      // Fall back to runtime initializer if static evaluation fails
    }
  }

  return folded
}

/**
 * Collect identifiers referenced by browser script statements, skipping initializers
 * of `ref(...)` declarations whose arguments were already folded to static literals.
 */
export function findBrowserReferencedIdsWithFolding(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  foldedRefInits: ReadonlyMap<string, string>,
): Set<string> {
  const refs = new Set<string>()
  if (!sfc.scriptAst) return refs

  const foldedStmtIndices = new Set<number>()
  for (const refName of foldedRefInits.keys()) {
    const info = analyzed.refs.get(refName)
    if (info) foldedStmtIndices.add(info.statementIndex)
  }

  const body = sfc.scriptAst.body
  for (const idx of analyzed.browserStatementIndices) {
    if (foldedStmtIndices.has(idx)) continue
    const stmt = body[idx]
    if (!stmt || stmt.type === 'ImportDeclaration') continue
    collectFreeIdentifiersFromNode(stmt, undefined, refs)
  }
  return refs
}

export function computeSharedObjectStaticNames(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  staticScope: Record<string, unknown>,
  excludedStaticNames: ReadonlySet<string> = new Set(),
): Set<string> {
  const shared = new Set<string>()
  const folded = computeFoldedRefInits(analyzed, staticScope, excludedStaticNames, sfc.filePath)
  const browserIds = findBrowserReferencedIdsWithFolding(sfc, analyzed, folded)
  if (browserIds.size === 0) return shared

  const candidates = new Set<string>()
  for (const imp of analyzed.staticDataImports) {
    for (const b of imp.bindings) candidates.add(b.localName)
  }
  for (const c of analyzed.staticConsts) candidates.add(c.name)

  for (const name of candidates) {
    if (!browserIds.has(name)) continue
    const val = staticScope[name]
    if ((typeof val === 'object' && val !== null) || typeof val === 'function') {
      shared.add(name)
    }
  }
  return shared
}

export function computeExcludedAndFoldedStatic(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  staticScope: Record<string, unknown>
  isRoot: boolean
  i18n?: PageI18nConfig
  locale?: string
}): {
  propDerivedConsts: Map<string, string>
  excludedStaticNames: Set<string>
  foldedRefInits: Map<string, string>
} {
  const { sfc, analyzed, staticScope, isRoot, i18n, locale } = params
  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed, !isRoot)
  const excludedLocale =
    analyzed.excludedLocaleStaticNames ??
    collectExcludedLocaleStaticNames(analyzed, isRoot, Boolean(i18n || locale !== undefined))
  const baseExcluded = isRoot
    ? new Set<string>()
    : new Set([...propNames, ...propDerivedConsts.keys(), ...excludedLocale])
  const excludedStaticNames = new Set([
    ...baseExcluded,
    ...computeSharedObjectStaticNames(sfc, analyzed, staticScope, baseExcluded),
  ])
  const foldedRefInits = computeFoldedRefInits(
    analyzed,
    staticScope,
    excludedStaticNames,
    sfc.filePath,
  )
  return { propDerivedConsts, excludedStaticNames, foldedRefInits }
}
