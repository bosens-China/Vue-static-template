import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import {
  analyzeAstScope,
  extractFreeIdentifiers,
  getStringLiteralValue,
  isNonReferenceKeyPosition,
  parseJsExpression,
  parseScriptAst,
  unwrapTsExpr,
  walkAst,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { collectPropDerivedNames } from '../../utils/initial-eval.js'
export {
  collectLiftedAndPatchedChildren,
  emitStaticPageOrLiftedBinding,
  formatNarrowedPageLiteral,
  prepareDynamicMountI18nForwarding,
  type DynamicMountI18nPlan,
  type ImplicitInitParam,
  type LiftedI18nProp,
} from './i18n-plan.js'

export interface LocaleDerivedInfo {
  pageObjNames: Set<string>
  destructuredLocaleNames: Set<string>
  destructuredAlternatesNames: Set<string>
  destructuredRootPrefixNames: Set<string>
  localeAliasConsts: Set<string>
  localeDerivedConsts: Set<string>
}

const NON_LOCALE_PAGE_KEYS = new Set(['rootPrefix', 'base', 'site', 'locales', 'defaultLocale'])

function exprTouchesPageLocaleOrHref(
  initExpr: string,
  pageObjNames: ReadonlySet<string>,
  hasMacroHref: boolean,
): boolean {
  let parsed: ReturnType<typeof parseJsExpression>
  try {
    parsed = parseJsExpression(initExpr)
  } catch {
    return false
  }
  let found = false
  walkAst(parsed.expr, (node, parent, key) => {
    if (found) return false
    if (
      hasMacroHref &&
      node.type === 'CallExpression' &&
      ((node.callee.type === 'Identifier' && node.callee.name === 'href') ||
        (node.callee.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.object.type === 'Identifier' &&
          node.callee.object.name === 'href' &&
          node.callee.property.type === 'Identifier' &&
          node.callee.property.name === 'locale'))
    ) {
      found = true
      return false
    }
    if (pageObjNames.size === 0) return undefined
    if (node.type === 'MemberExpression') {
      const obj = unwrapTsExpr(node.object)
      if (obj?.type === 'Identifier' && pageObjNames.has(obj.name)) {
        const propName =
          !node.computed && node.property.type === 'Identifier'
            ? node.property.name
            : node.computed
              ? getStringLiteralValue(node.property)
              : null
        if (propName === 'locale' || propName === 'alternates') {
          found = true
          return false
        }
        if (propName !== null && NON_LOCALE_PAGE_KEYS.has(propName)) {
          return false
        }
        return false
      }
      return undefined
    }
    if (node.type === 'Identifier' && pageObjNames.has(node.name)) {
      if (parent?.type === 'MemberExpression' && key === 'object') return undefined
      if (parent?.type === 'Property' && key === 'key' && !parent.computed) return undefined
      found = true
      return false
    }
    return undefined
  })
  return found
}

function isMacroHrefActive(analyzed: AnalyzedScript): boolean {
  if (analyzed.usesHref) return true
  if (analyzed.props.some((p) => p.localName === 'href')) return false
  if (analyzed.hygiene) return !analyzed.hygiene.declared.has('href')
  if (
    analyzed.nonStaticBindings.has('href') ||
    analyzed.staticConsts.some((c) => c.name === 'href') ||
    analyzed.staticDataImports.some((imp) => imp.bindings.some((b) => b.localName === 'href')) ||
    analyzed.refs.has('href') ||
    analyzed.computeds.has('href') ||
    analyzed.templateRefs.has('href') ||
    analyzed.composableBindings.has('href') ||
    analyzed.derivedReactiveVars.has('href') ||
    analyzed.models.has('href') ||
    analyzed.emitVarName === 'href'
  ) {
    return false
  }
  return true
}

export function collectLocaleDerivedInfo(
  analyzed: AnalyzedScript,
  excludedPropDerived?: ReadonlySet<string>,
): LocaleDerivedInfo {
  const pageObjNames = new Set<string>()
  const destructuredLocaleNames = new Set<string>()
  const destructuredAlternatesNames = new Set<string>()
  const destructuredRootPrefixNames = new Set<string>()

  for (const d of analyzed.usePageDecls) {
    if (d.destructuredKeys) {
      for (const entry of d.destructuredKeys) {
        if (entry.pageKey === 'locale') destructuredLocaleNames.add(entry.localName)
        else if (entry.pageKey === 'alternates') destructuredAlternatesNames.add(entry.localName)
        else if (entry.pageKey === 'rootPrefix') destructuredRootPrefixNames.add(entry.localName)
      }
    } else {
      const id = d.patternSrc.trim()
      if (/^[A-Za-z_$][\w$]*$/.test(id)) pageObjNames.add(id)
    }
  }

  const localeAliasConsts = new Set<string>()
  const localeDerivedConsts = new Set<string>()
  const tracked = new Set<string>([...destructuredLocaleNames, ...destructuredAlternatesNames])
  const hasMacroHref = isMacroHrefActive(analyzed)

  for (const sc of analyzed.staticConsts) {
    const trimmed = sc.initExpr.trim()
    const memberMatch = /^([A-Za-z_$][\w$]*)\.locale$/.exec(trimmed)
    const isDirectAlias =
      (memberMatch !== null && pageObjNames.has(memberMatch[1]!)) ||
      destructuredLocaleNames.has(trimmed) ||
      localeAliasConsts.has(trimmed)
    if (isDirectAlias && !excludedPropDerived?.has(sc.name)) {
      localeAliasConsts.add(sc.name)
      tracked.add(sc.name)
      continue
    }
    if (excludedPropDerived?.has(sc.name)) continue

    const ids = extractFreeIdentifiers(sc.initExpr)
    let touchesTracked = false
    for (const id of ids) {
      if (tracked.has(id)) {
        touchesTracked = true
        break
      }
    }
    if (touchesTracked || exprTouchesPageLocaleOrHref(sc.initExpr, pageObjNames, hasMacroHref)) {
      localeDerivedConsts.add(sc.name)
      tracked.add(sc.name)
    }
  }

  return {
    pageObjNames,
    destructuredLocaleNames,
    destructuredAlternatesNames,
    destructuredRootPrefixNames,
    localeAliasConsts,
    localeDerivedConsts,
  }
}

export function collectExcludedLocaleStaticNames(
  analyzed: AnalyzedScript,
  isRoot: boolean,
  isLocaleActive: boolean,
): Set<string> {
  if (isRoot || !isLocaleActive) return new Set()
  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed, true)
  const excludedPropDerived = new Set([...propNames, ...propDerivedConsts.keys()])
  const info = collectLocaleDerivedInfo(analyzed, excludedPropDerived)
  return new Set([
    ...info.destructuredLocaleNames,
    ...info.destructuredAlternatesNames,
    ...info.localeAliasConsts,
    ...info.localeDerivedConsts,
  ])
}

export function doesExprTouchLocale(
  expr: string,
  analyzed: AnalyzedScript,
  info: LocaleDerivedInfo,
): boolean {
  const ids = extractFreeIdentifiers(expr)
  for (const id of ids) {
    if (
      info.destructuredLocaleNames.has(id) ||
      info.destructuredAlternatesNames.has(id) ||
      info.localeAliasConsts.has(id) ||
      info.localeDerivedConsts.has(id)
    ) {
      return true
    }
  }
  return exprTouchesPageLocaleOrHref(expr, info.pageObjNames, isMacroHrefActive(analyzed))
}

/** Identifier-aware containment test (`\b` treats `$` as a boundary and misses `$page`). */
function mentionsIdentifier(src: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\w$])${escaped}(?![\\w$])`).test(src)
}

/**
 * Inspect all browser references to a set of top-level object bindings.
 * Returns a map from binding name to the exact set of statically accessed property keys
 * when (and only when) every reference is a static member read (`obj.foo` / `obj['foo']`)
 * or non-rest static object destructuring (`const { a, b } = obj`).
 */
export function collectNarrowedObjectAccess(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  candidates: ReadonlySet<string>
  extraExprSources: readonly string[]
  bindingExprs?: readonly string[]
}): Map<string, Set<string>> {
  const { sfc, analyzed, candidates, extraExprSources, bindingExprs = [] } = params
  const narrowed = new Map<string, Set<string>>()
  if (candidates.size === 0) return narrowed
  for (const name of candidates) narrowed.set(name, new Set<string>())

  const disqualified = new Set<string>()
  const inspectProgram = (program: NonNullable<ParsedSfc['scriptAst']>): void => {
    const analysis = analyzeAstScope(program)
    const rootScope = analysis.rootScope
    for (const stmt of program.body) {
      if (stmt.type === 'ImportDeclaration') continue
      walkScopedRuntimeAst(
        stmt,
        (node, parent, key, scope) => {
          if (node.type !== 'Identifier' || !candidates.has(node.name)) return undefined
          if (disqualified.has(node.name)) return false
          if (isNonReferenceKeyPosition(parent, key) || isBindingIdentifierPosition(parent, key)) {
            return false
          }
          const owner = scope.find_owner(node.name)
          if (owner !== null && owner !== rootScope) return false
          if (parent?.type === 'MemberExpression' && key === 'object') {
            const propName =
              !parent.computed && parent.property.type === 'Identifier'
                ? parent.property.name
                : parent.computed
                  ? getStringLiteralValue(parent.property)
                  : null
            if (propName !== null) {
              narrowed.get(node.name)?.add(propName)
              return false
            }
          }
          if (
            parent?.type === 'VariableDeclarator' &&
            key === 'init' &&
            parent.id.type === 'ObjectPattern'
          ) {
            const keys: string[] = []
            let allStatic = parent.id.properties.length > 0
            for (const prop of parent.id.properties) {
              if (prop.type !== 'Property') {
                allStatic = false
                break
              }
              const propName =
                !prop.computed && prop.key.type === 'Identifier'
                  ? prop.key.name
                  : getStringLiteralValue(prop.key)
              if (propName === null) {
                allStatic = false
                break
              }
              keys.push(propName)
            }
            if (allStatic) {
              const set = narrowed.get(node.name)
              if (set) for (const k of keys) set.add(k)
              return false
            }
          }
          disqualified.add(node.name)
          narrowed.delete(node.name)
          return false
        },
        analysis,
      )
    }
  }

  const disqualifyMentioned = (src: string): void => {
    for (const name of candidates) {
      if (mentionsIdentifier(src, name)) {
        disqualified.add(name)
        narrowed.delete(name)
      }
    }
  }

  if (sfc.scriptAst) {
    const browserBody = sfc.scriptAst.body.filter((_, idx) =>
      analyzed.browserStatementIndices.has(idx),
    )
    if (browserBody.length > 0) inspectProgram({ ...sfc.scriptAst, body: browserBody })
  }

  for (const src of extraExprSources) {
    if (!src.trim()) continue
    const parsed = parseScriptAst(src, false)
    if (!parsed.error) inspectProgram(parsed.program)
    else disqualifyMentioned(src)
  }

  for (const src of bindingExprs) {
    const trimmed = src.trim()
    if (!trimmed) continue
    const wrapped = parseScriptAst(`(${trimmed})`, false)
    if (!wrapped.error) {
      inspectProgram(wrapped.program)
    } else {
      const stmtParsed = parseScriptAst(trimmed, false)
      if (!stmtParsed.error) inspectProgram(stmtParsed.program)
      else disqualifyMentioned(trimmed)
    }
  }

  for (const [name, keys] of narrowed) {
    if (keys.size === 0) narrowed.delete(name)
  }
  return narrowed
}
