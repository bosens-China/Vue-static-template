import type { Node } from 'oxc-parser'
import { resolveStaticPropValues, type AnalyzedScript } from '../../sfc/analyze-script.js'
import { enrichStaticEvalDiagnostic } from '../../sfc/macro-decl/static-origin.js'
import type { ParsedSfc, TemplateElementNode } from '../../sfc/parse.js'
import { VueStaticCompileError, type ComponentIdentity } from '../../types.js'
import { extractFreeIdentifiers, parseJsExpression, walkAst } from '../../utils/ast.js'
import { trySerializeStaticJsValue } from '../../utils/eval/serialize.js'
import { applyPatches, bindDestructuredPattern } from '../../utils/expr.js'
import { toEmitCallbackName } from '../../utils/html.js'
import { collectPropDerivedNames } from '../../utils/initial-eval.js'
import { loadImportedStyles } from '../assets/index.js'
import type { CompilePageContext, RenderComponentOptions } from '../context.js'
import { createScopedPageHref } from '../routing/index.js'
import { normalizeIdentityPath } from '../variants/identity-registry.js'
import { evaluateStaticConstsWithDemotion, loadNeededStaticData } from '../variants/static-data.js'
import type { InlineAstRewriteContext } from './expr-rewrite.js'

export function collectCapturedParentIds(ctx: InlineAstRewriteContext): Set<string> {
  const ids = new Set<string>()
  for (const expr of ctx.exprMap.values()) {
    for (const id of extractFreeIdentifiers(expr)) ids.add(id)
  }
  for (const expr of ctx.emitHandlers.values()) {
    for (const id of extractFreeIdentifiers(expr)) ids.add(id)
  }
  return ids
}

export function renamePatternBindings(
  pattern: string,
  renameMap: ReadonlyMap<string, string>,
): string {
  if (renameMap.size === 0) return pattern
  const trimmed = pattern.trim()
  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) return renameMap.get(trimmed) ?? pattern
  try {
    const wrapped = `(${pattern}) => 0`
    const parsed = parseJsExpression(wrapped)
    if (parsed.expr.type !== 'ArrowFunctionExpression') return pattern
    const shift = parsed.offsetShift + 1
    const patches: Array<{ start: number; end: number; replacement: string }> = []
    const walkPattern = (node: Node): void => {
      if (node.type === 'Identifier') {
        const next = renameMap.get(node.name)
        if (next)
          patches.push({ start: node.start - shift, end: node.end - shift, replacement: next })
      } else if (node.type === 'AssignmentPattern') {
        walkPattern(node.left)
      } else if (node.type === 'RestElement') {
        walkPattern(node.argument)
      } else if (node.type === 'ArrayPattern') {
        for (const el of node.elements) if (el) walkPattern(el)
      } else if (node.type === 'ObjectPattern') {
        for (const prop of node.properties) {
          if (prop.type === 'RestElement') walkPattern(prop.argument)
          else if (prop.shorthand && prop.value.type === 'Identifier') {
            const next = renameMap.get(prop.value.name)
            if (next) {
              patches.push({
                start: prop.start - shift,
                end: prop.end - shift,
                replacement: `${prop.value.name}: ${next}`,
              })
            }
          } else walkPattern(prop.value)
        }
      } else {
        walkAst(node, () => false)
      }
    }
    for (const p of parsed.expr.params) walkPattern(p)
    return applyPatches(pattern, patches)
  } catch {
    return pattern
  }
}

export interface ActiveStyleLayer {
  imported: string[]
  components: string[]
}

const ISOLATED_INLINED_SYM = Symbol('vue-static:isolated-inlined')
export const ACTIVE_STYLE_LAYERS = new WeakMap<CompilePageContext, ActiveStyleLayer>()

type IsolatedTaggedElement = TemplateElementNode & {
  [ISOLATED_INLINED_SYM]?: true
}

export function markIsolatedInlinedElement(el: TemplateElementNode): void {
  ;(el as IsolatedTaggedElement)[ISOLATED_INLINED_SYM] = true
}

export function isIsolatedInlinedElement(el: TemplateElementNode): boolean {
  return Boolean((el as IsolatedTaggedElement)[ISOLATED_INLINED_SYM])
}

export function registerComponentImportedStyles(
  ctx: CompilePageContext,
  filePath: string,
  analyzed: AnalyzedScript,
): void {
  loadImportedStyles(ctx, analyzed, filePath)
  const activeLayer = ACTIVE_STYLE_LAYERS.get(ctx)
  if (activeLayer && analyzed.styleImports.length > 0 && ctx.resolver) {
    for (const imp of analyzed.styleImports) {
      const resolved = ctx.resolver.resolveImport(imp.specifier, filePath)
      const norm = resolved ? normalizeIdentityPath(resolved) : undefined
      for (const [key, asset] of ctx.importedStyles) {
        if (norm && asset.sourceFile && normalizeIdentityPath(asset.sourceFile) === norm) {
          if (!activeLayer.imported.includes(key)) activeLayer.imported.push(key)
          break
        }
      }
    }
  }
}

export function registerChildComponentCss(
  ctx: CompilePageContext,
  filePath: string,
  sfc: ParsedSfc,
  identity: ComponentIdentity,
  isRoot: boolean,
  inlineSource?: string,
) {
  const compiled = ctx.compileComponentStyles(
    filePath,
    sfc.styles,
    identity.scopeAttr,
    inlineSource,
  )
  if (!isRoot && compiled.css.trim()) {
    if (!ctx.componentStyles.has(identity.kebabName)) {
      const fileName = `assets/css/components/${identity.kebabName}.css`
      const baseKebab = identity.baseKebabName ?? identity.kebabName
      ctx.componentStyles.set(identity.kebabName, {
        fileName,
        code: compiled.css,
        sourceFile: filePath,
        baseFileName: `assets/css/components/${baseKebab}.css`,
      })
    }
    const activeLayer = ACTIVE_STYLE_LAYERS.get(ctx)
    if (activeLayer && !activeLayer.components.includes(identity.kebabName)) {
      activeLayer.components.push(identity.kebabName)
    }
  }
  return compiled
}

function collectHostReservedNames(
  opts: RenderComponentOptions,
  ancestorReservedNames?: ReadonlySet<string>,
): Set<string> {
  const hygiene = opts.analyzed.hygiene
  const taken = new Set<string>([
    ...(hygiene?.allUsed ?? []),
    ...Object.values(hygiene?.domHelpers ?? {}),
    ...Object.values(hygiene?.reactivityAliases ?? {}),
    ...(hygiene?.computedGetterMap.values() ?? []),
    ...(hygiene?.emitCallbackMap.values() ?? []),
    ...opts.analyzed.emitEvents.map(toEmitCallbackName),
    ...(ancestorReservedNames ?? []),
    'root',
    'rootPrefix',
    'props',
    '__props',
  ])
  for (const p of opts.analyzed.props) taken.add(p.localName)
  for (const c of opts.analyzed.staticConsts) taken.add(c.name)
  for (const imp of opts.analyzed.staticDataImports) {
    for (const b of imp.bindings) taken.add(b.localName)
  }
  for (const n of opts.analyzed.refs.keys()) taken.add(n)
  for (const n of opts.analyzed.computeds.keys()) taken.add(n)
  for (const n of opts.analyzed.templateRefs.keys()) taken.add(n)
  for (const n of opts.analyzed.composableBindings) taken.add(n)
  for (const h of opts.bindings.hoistedInlineImports) taken.add(h.localName)
  return taken
}

/**
 * Hoist non-serializable external imports (e.g. runtime helper functions) from an inlined
 * stateless child component onto the host component's bindings, with deduplication and
 * hygiene disambiguation against host and intermediate ancestor identifiers.
 */
export function registerHoistedChildImports(params: {
  childFilePath: string
  childAnalyzed: AnalyzedScript
  baseChildScope: Record<string, unknown>
  hostOpts: RenderComponentOptions
  ancestorReservedNames?: ReadonlySet<string>
}): Map<string, string> {
  const { childFilePath, childAnalyzed, baseChildScope, hostOpts, ancestorReservedNames } = params
  const renames = new Map<string, string>()
  if (childAnalyzed.staticDataImports.length === 0) return renames

  const resolver = hostOpts.pageCtx.resolver
  const resolveKey = (specifier: string, fromFile: string): string => {
    const resolved = resolver?.resolveImport(specifier, fromFile)
    return resolved
      ? normalizeIdentityPath(resolved)
      : `${normalizeIdentityPath(fromFile)}::${specifier}`
  }

  let taken: Set<string> | null = null
  for (const imp of childAnalyzed.staticDataImports) {
    if (imp.assetMode || imp.specifier.endsWith('.json')) continue
    const impKey = resolveKey(imp.specifier, childFilePath)
    for (const b of imp.bindings) {
      const inScope = b.localName in baseChildScope
      if (inScope && trySerializeStaticJsValue(baseChildScope[b.localName]) !== null) {
        continue
      }
      // Reuse an identical non-serializable import already declared on the host when not shadowed by intermediate layers
      const hostMatch = hostOpts.analyzed.staticDataImports.find(
        (hi) =>
          !hi.assetMode &&
          !hi.specifier.endsWith('.json') &&
          resolveKey(hi.specifier, hostOpts.sfc.filePath) === impKey &&
          hi.bindings.some(
            (hb) =>
              hb.importedName === b.importedName &&
              !ancestorReservedNames?.has(hb.localName) &&
              (!(hb.localName in hostOpts.staticScope) ||
                trySerializeStaticJsValue(hostOpts.staticScope[hb.localName]) === null),
          ),
      )
      const hostBinding = hostMatch?.bindings.find(
        (hb) => hb.importedName === b.importedName && !ancestorReservedNames?.has(hb.localName),
      )
      if (hostBinding) {
        renames.set(b.localName, hostBinding.localName)
        continue
      }
      const existing = hostOpts.bindings.hoistedInlineImports.find(
        (h) =>
          h.importedName === b.importedName &&
          resolveKey(h.specifier, h.sourceFile) === impKey &&
          !ancestorReservedNames?.has(h.localName),
      )
      if (existing) {
        renames.set(b.localName, existing.localName)
        continue
      }
      taken ??= collectHostReservedNames(hostOpts, ancestorReservedNames)
      let localName = b.localName
      if (taken.has(localName)) {
        let suffix = 2
        while (taken.has(`${b.localName}${suffix}`)) suffix++
        localName = `${b.localName}${suffix}`
      }
      taken.add(localName)
      hostOpts.bindings.hoistedInlineImports.push({
        specifier: imp.specifier,
        sourceFile: childFilePath,
        importedName: b.importedName,
        localName,
      })
      renames.set(b.localName, localName)
    }
  }
  return renames
}

export async function evaluateInlinedChildScope(
  pageCtx: CompilePageContext,
  childFilePath: string,
  childSfc: ParsedSfc,
  rawChildAnalyzed: AnalyzedScript,
): Promise<{ baseChildScope: Record<string, unknown>; childAnalyzed: AnalyzedScript }> {
  let currentAnalyzed = rawChildAnalyzed
  try {
    const baseChildScope = await loadNeededStaticData(
      pageCtx,
      childSfc,
      rawChildAnalyzed,
      childFilePath,
    )
    const childAnalyzed = pageCtx.withRuntime(() => {
      for (const d of rawChildAnalyzed.usePageDecls) {
        const bound = bindDestructuredPattern(d.patternSrc, pageCtx.pageContext, childFilePath)
        Object.assign(baseChildScope, bound)
      }
      const scope = resolveStaticPropValues(rawChildAnalyzed, {}, baseChildScope, childFilePath)
      if (!('href' in scope)) {
        const { rootPrefix, cleanUrls, indexRoutes, i18n } = pageCtx
        scope.href = createScopedPageHref({
          rootPrefix,
          cleanUrls,
          indexRoutes,
          i18n,
          locale: pageCtx.pageContext.locale,
        })
      }
      const { propDerivedConsts } = collectPropDerivedNames(rawChildAnalyzed)
      const skip = propDerivedConsts.size > 0 ? new Set(propDerivedConsts.keys()) : undefined
      const demoted = evaluateStaticConstsWithDemotion(
        rawChildAnalyzed,
        scope,
        childFilePath,
        skip,
        childSfc,
      )
      currentAnalyzed = demoted
      for (const sc of demoted.staticConsts) {
        if (!skip?.has(sc.name) && !(sc.name in baseChildScope) && sc.name in scope) {
          baseChildScope[sc.name] = scope[sc.name]
        }
      }
      return demoted
    })
    return { baseChildScope, childAnalyzed }
  } catch (err) {
    if (err instanceof VueStaticCompileError && err.diagnostic.file === childFilePath) {
      const enriched = enrichStaticEvalDiagnostic(err.diagnostic, currentAnalyzed)
      if (enriched !== err.diagnostic || !err.diagnostic.frame) {
        throw new VueStaticCompileError(enriched, childSfc.source)
      }
    }
    throw err
  }
}
