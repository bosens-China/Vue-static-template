import type { AnalyzedScript } from '../../sfc/analyze-script.js'
import type { ParsedSfc } from '../../sfc/parse.js'
import {
  analyzeAstScope,
  isNonReferenceKeyPosition,
  parseScriptAst,
  walkScopedRuntimeAst,
} from '../../utils/ast.js'
import { isBindingIdentifierPosition } from '../../codegen/helpers/pruning/ast.js'
import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'

/**
 * Inspect all browser references to top-level `const page = usePage()` bindings.
 * Returns a map from binding name to the exact set of statically accessed property names
 * when (and only when) every reference is a simple `page.<ident>` member read.
 */
export function collectNarrowedUsePageAccess(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  browserReferencedIds: ReadonlySet<string>
  extraExprSources: readonly string[]
}): Map<string, Set<string>> {
  const { sfc, analyzed, browserReferencedIds, extraExprSources } = params
  const narrowed = new Map<string, Set<string>>()
  if (analyzed.usePageDecls.length === 0) return narrowed

  const candidates = new Set<string>()
  for (const decl of analyzed.usePageDecls) {
    const trimmed = decl.patternSrc.trim()
    if (
      /^[A-Za-z_$][\w$]*$/.test(trimmed) &&
      decl.boundNames.length === 1 &&
      decl.boundNames[0] === trimmed &&
      browserReferencedIds.has(trimmed)
    ) {
      candidates.add(trimmed)
      narrowed.set(trimmed, new Set<string>())
    }
  }
  if (candidates.size === 0) return narrowed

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
          if (
            parent?.type === 'MemberExpression' &&
            key === 'object' &&
            !parent.computed &&
            parent.property.type === 'Identifier'
          ) {
            narrowed.get(node.name)?.add(parent.property.name)
            return false
          }
          disqualified.add(node.name)
          narrowed.delete(node.name)
          return false
        },
        analysis,
      )
    }
  }

  if (sfc.scriptAst) {
    const browserBody = sfc.scriptAst.body.filter((_, idx) =>
      analyzed.browserStatementIndices.has(idx),
    )
    if (browserBody.length > 0) {
      inspectProgram({ ...sfc.scriptAst, body: browserBody })
    }
  }

  for (const src of extraExprSources) {
    if (!src.trim()) continue
    const parsed = parseScriptAst(src, false)
    if (!parsed.error) {
      inspectProgram(parsed.program)
    } else {
      // Conservative fallback: if an expression snippet mentions a candidate, don't narrow it
      for (const name of candidates) {
        if (mentionsIdentifier(src, name)) {
          disqualified.add(name)
          narrowed.delete(name)
        }
      }
    }
  }

  for (const [name, keys] of narrowed) {
    if (keys.size === 0) narrowed.delete(name)
  }
  return narrowed
}

/** Identifier-aware containment test (`\b` treats `$` as a boundary and misses `$page`). */
function mentionsIdentifier(src: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?<![\\w$])${escaped}(?![\\w$])`).test(src)
}

export function formatNarrowedPageLiteral(
  accessedKeys: ReadonlySet<string>,
  fullValue: unknown,
  dynamicRootPrefixParam: string | null,
): string | null {
  if (!fullValue || typeof fullValue !== 'object') return null
  const record = fullValue as Record<string, unknown>
  const entries: string[] = []
  for (const key of [...accessedKeys].sort()) {
    if (key === 'rootPrefix' && dynamicRootPrefixParam) {
      entries.push(
        dynamicRootPrefixParam === 'rootPrefix'
          ? 'rootPrefix'
          : `rootPrefix: ${dynamicRootPrefixParam}`,
      )
      continue
    }
    if (!(key in record)) continue
    const serialized = trySerializeStaticJsValue(record[key])
    if (serialized === null) return null
    entries.push(`${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${serialized}`)
  }
  return `{ ${entries.join(', ')} }`
}

export function planRootPrefixForwarding(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  isRoot: boolean
  rootPrefix?: string
  runtimePropNames: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  browserReferencedIds: ReadonlySet<string>
  childInits: ReadonlyArray<{
    componentKebab: string
    componentPascal: string
    instanceId: string
    runtimeProps: Array<{ key: string; expr: string; isDynamic?: boolean }>
    eventCallbacks: Array<{
      callbackName: string
      handlerExpr: string
      modelTargetVar?: string
      isMemberTarget?: boolean
    }>
    needsRootPrefix?: boolean
  }>
  dynamicFnLines: readonly string[]
  allocateFallbackParam: () => string
  reserveParam: (name: string) => void
}): {
  narrowedUsePage: Map<string, Set<string>>
  rootPrefixAliasConsts: Set<string>
  needsDynamicRootPrefix: boolean
  rootPrefixParam: string | null
  implicitRootPrefixParam: string | null
  hrefRootPrefixExpr: string | undefined
  patchedChildInits: typeof params.childInits
} {
  const {
    sfc,
    analyzed,
    isRoot,
    rootPrefix,
    runtimePropNames,
    declaredNames,
    browserReferencedIds,
    childInits,
    dynamicFnLines,
    allocateFallbackParam,
    reserveParam,
  } = params
  const narrowedUsePage = collectNarrowedUsePageAccess({
    sfc,
    analyzed,
    browserReferencedIds,
    extraExprSources: dynamicFnLines,
  })
  const hasHrefProp = analyzed.props.some((p) => p.localName === 'href')
  const shadowedHref = !analyzed.usesHref && (declaredNames.has('href') || hasHrefProp)
  const usesRuntimeHref = browserReferencedIds.has('href') && !shadowedHref
  const anyPageUsesRootPrefix = [...narrowedUsePage.values()].some((k) => k.has('rootPrefix'))
  const pageIdNames = new Set(
    analyzed.usePageDecls
      .filter((d) => /^[A-Za-z_$][\w$]*$/.test(d.patternSrc.trim()))
      .map((d) => d.patternSrc.trim()),
  )
  const rootPrefixAliasConsts = new Set<string>()
  if (!isRoot && pageIdNames.size > 0) {
    for (const sc of analyzed.staticConsts) {
      const m = /^([A-Za-z_$][\w$]*)\.rootPrefix$/.exec(sc.initExpr.trim())
      if (m && pageIdNames.has(m[1]!) && browserReferencedIds.has(sc.name)) {
        rootPrefixAliasConsts.add(sc.name)
      }
    }
  }
  const childNeedsRootPrefix = childInits.some((c) => c.needsRootPrefix)
  const needsDynamicRootPrefix =
    !isRoot &&
    (usesRuntimeHref ||
      anyPageUsesRootPrefix ||
      rootPrefixAliasConsts.size > 0 ||
      childNeedsRootPrefix)

  let rootPrefixParam: string | null = null
  let implicitRootPrefixParam: string | null = null
  if (needsDynamicRootPrefix) {
    const hasProp = analyzed.props.some(
      (p) => p.localName === 'rootPrefix' && runtimePropNames.has(p.localName),
    )
    if (hasProp) {
      rootPrefixParam = 'rootPrefix'
    } else if (
      declaredNames.has('rootPrefix') ||
      (analyzed.staticConsts.some((c) => c.name === 'rootPrefix') &&
        !rootPrefixAliasConsts.has('rootPrefix'))
    ) {
      rootPrefixParam = allocateFallbackParam()
      implicitRootPrefixParam = rootPrefixParam
    } else {
      reserveParam('rootPrefix')
      rootPrefixParam = 'rootPrefix'
      implicitRootPrefixParam = 'rootPrefix'
    }
  }

  const patchedChildInits = childNeedsRootPrefix
    ? childInits.map((c) => {
        if (!c.needsRootPrefix || c.runtimeProps.some((rp) => rp.key === 'rootPrefix')) return c
        return {
          ...c,
          runtimeProps: [
            ...c.runtimeProps,
            {
              key: 'rootPrefix',
              expr: isRoot ? JSON.stringify(rootPrefix ?? './') : rootPrefixParam!,
            },
          ],
        }
      })
    : childInits

  return {
    narrowedUsePage,
    rootPrefixAliasConsts,
    needsDynamicRootPrefix,
    rootPrefixParam,
    implicitRootPrefixParam,
    hrefRootPrefixExpr: rootPrefixParam ?? undefined,
    patchedChildInits,
  }
}

export function resolveRootPrefixAndChunks(params: {
  sfc: ParsedSfc
  analyzed: AnalyzedScript
  isRoot: boolean
  rootPrefix?: string
  runtimePropNames: ReadonlySet<string>
  declaredNames: ReadonlySet<string>
  browserReferencedIds: ReadonlySet<string>
  importedBindingNames: ReadonlySet<string>
  propDerivedConsts: ReadonlyMap<string, string>
  useSignalPropBox: boolean
  propSignalMap: ReadonlyMap<string, string>
  staticScope: Record<string, unknown>
  childInits: Parameters<typeof planRootPrefixForwarding>[0]['childInits']
  dynamicFnLines: readonly string[]
  allocateFallbackParam: () => string
  reserveParam: (name: string) => void
  collectChunks: (opts: {
    analyzed: AnalyzedScript
    browserReferencedIds: ReadonlySet<string>
    runtimePropNames: ReadonlySet<string>
    importedBindingNames: ReadonlySet<string>
    isRoot: boolean
    propDerivedConsts: ReadonlyMap<string, string>
    useSignalPropBox: boolean
    propSignalMap: ReadonlyMap<string, string>
    staticScope: Record<string, unknown>
    filePath: string
    narrowedUsePage: ReadonlyMap<string, ReadonlySet<string>>
    rootPrefixAliasConsts: ReadonlySet<string>
    dynamicRootPrefixParam: string | null
  }) => { staticValueChunks: string[]; propDerivedChunks: string[] }
}) {
  const rpPlan = planRootPrefixForwarding(params)
  const chunks = params.collectChunks({
    analyzed: params.analyzed,
    browserReferencedIds: params.browserReferencedIds,
    runtimePropNames: params.runtimePropNames,
    importedBindingNames: params.importedBindingNames,
    isRoot: params.isRoot,
    propDerivedConsts: params.propDerivedConsts,
    useSignalPropBox: params.useSignalPropBox,
    propSignalMap: params.propSignalMap,
    staticScope: params.staticScope,
    filePath: params.sfc.filePath,
    narrowedUsePage: rpPlan.narrowedUsePage,
    rootPrefixAliasConsts: rpPlan.rootPrefixAliasConsts,
    dynamicRootPrefixParam: rpPlan.rootPrefixParam,
  })
  return { rpPlan, ...chunks }
}
