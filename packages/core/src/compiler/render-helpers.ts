import { posixBasename, posixDirname, posixRelative } from '../utils/path.js'
import type { CompilerRuntime, FormatOption } from '../runtime/adapter.js'
import type { CompiledAsset, PageMeta } from '../types.js'
import { applyFormatOption } from '../format.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateDirectiveNode,
  type TemplateElementNode,
} from '../sfc/parse.js'
import {
  findReferencedIdentifiersInBrowserScript,
  type AnalyzedScript,
  type ComponentImportInfo,
} from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import {
  collectPropDerivedNames,
  getInitialReactiveScope,
  tryEvaluateInitialExpr,
} from '../utils/initial-eval.js'
export { collectPropDerivedNames }
import { toCamelCase, toKebabCase, toPascalCase } from '../utils/html.js'
import { buildSignalToPropMap } from '../codegen/helpers/props/index.js'
import { collectTemplateNodesIds } from '../codegen/helpers/pruning/watch.js'
import { buildForLocalVars } from '../codegen/helpers/dynamic-for.js'
import {
  extractKeyDirectiveExpr,
  hasEditableDescendant,
} from '../codegen/helpers/keyed-for/codegen.js'
import type { CompilePageContext, ComponentRenderBindings } from './context.js'
import {
  parseForDirective,
  parseForExpression,
  type ParsedForExpr,
} from './fallthrough/html-anchors.js'

export { parseForDirective, parseForExpression, type ParsedForExpr }

export function resolveImportedComponent(
  tag: string,
  analyzed: AnalyzedScript,
): ComponentImportInfo | null {
  const direct = analyzed.componentImports.get(tag)
  if (direct) {
    return direct
  }
  const pascal = toPascalCase(tag)
  return analyzed.componentImports.get(pascal) ?? null
}

export function findDirective(
  el: TemplateElementNode,
  name: string,
): TemplateDirectiveNode | undefined {
  return el.props.find(
    (p): p is TemplateDirectiveNode => p.type === NODE_TYPES.DIRECTIVE && p.name === name,
  )
}

export function stripDirectives(el: TemplateElementNode, names: Set<string>): TemplateElementNode {
  return {
    ...el,
    props: el.props.filter((p) => !(p.type === NODE_TYPES.DIRECTIVE && names.has(p.name))),
  }
}

export function buildStaticSubstitutions(
  scope: Record<string, unknown>,
  reactiveVars: ReadonlySet<string>,
  excludedNames?: ReadonlySet<string>,
): Map<string, unknown> {
  const map = new Map<string, unknown>()
  for (const [k, v] of Object.entries(scope)) {
    if (!reactiveVars.has(k) && !excludedNames?.has(k) && typeof v !== 'function') {
      map.set(k, v)
    }
  }
  return map
}

export function getRuntimeExcludedStaticNames(
  analyzed: AnalyzedScript,
  isRoot: boolean,
): Set<string> | undefined {
  const shared = analyzed.sharedObjectStaticNames
  if (isRoot) {
    return shared && shared.size > 0 ? new Set(shared) : undefined
  }
  const { propNames, propDerivedConsts } = collectPropDerivedNames(analyzed, true)
  const localeExcluded = analyzed.excludedLocaleStaticNames
  return new Set([
    ...propNames,
    ...propDerivedConsts.keys(),
    ...(shared ?? []),
    ...(localeExcluded ?? []),
  ])
}

export function tryEvalInitialPropValue(
  expr: string,
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
  localStaticVars?: ReadonlySet<string>,
): { ok: true; value: unknown } | { ok: false } {
  const initial = getInitialReactiveScope(staticScope, analyzed)
  return tryEvaluateInitialExpr(expr, initial, analyzed.reactiveVarNames, localStaticVars)
}

export function tryEvalInitialValue(
  expr: string,
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
  localStaticVars?: ReadonlySet<string>,
): unknown {
  const res = tryEvalInitialPropValue(expr, staticScope, analyzed, localStaticVars)
  return res.ok ? res.value : ''
}

export function warnIfUnkeyedEditableFor(
  strippedEl: TemplateElementNode,
  pageCtx: CompilePageContext,
  file: string,
  line?: number,
): void {
  if (extractKeyDirectiveExpr(strippedEl) === null && hasEditableDescendant([strippedEl])) {
    pageCtx.addWarning({
      code: 'UNKEYED_EDITABLE_V_FOR',
      message:
        'Dynamic `v-for` contains editable form controls without a `:key` binding; add a stable `:key` to preserve input state, focus, and selection across list updates.',
      file,
      line,
    })
  }
}

export function checkDynamicTreeHelpers(
  nodes: TemplateChildNode[],
  bindings: ComponentRenderBindings,
): void {
  for (const n of nodes) {
    if (n.type === NODE_TYPES.ELEMENT) {
      for (const p of n.props) {
        if (p.type === NODE_TYPES.DIRECTIVE && p.name === 'bind') {
          if (!p.arg) {
            bindings.needsBindHelper = true
            bindings.needsClassHelper = true
            bindings.needsStyleHelper = true
          } else {
            if (p.arg.content === 'class') bindings.needsClassHelper = true
            if (p.arg.content === 'style') bindings.needsStyleHelper = true
          }
        }
      }
      checkDynamicTreeHelpers(n.children, bindings)
    }
  }
}

export function normalizePagePrefix(prefix?: string): string {
  if (!prefix) return 'index'
  const cleaned = prefix
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.(html|js|css)$/, '')
  return cleaned || 'index'
}

export function computeJsImportPrefixes(jsFileName: string): {
  vendorPrefix: string
  compImportPrefix: string
} {
  const normalized = jsFileName.replace(/\\/g, '/').replace(/^\/+/, '')
  const dir = posixDirname(normalized)
  const relTo = (targetDir: string): string => {
    const rel = posixRelative(dir, targetDir)
    if (!rel) return './'
    return rel.startsWith('.') ? `${rel}/` : `./${rel}/`
  }
  return {
    vendorPrefix: relTo('assets/js/vendor'),
    compImportPrefix: relTo('assets/js/components'),
  }
}

export function isComponentInteractiveStaticCheck(
  analyzed: AnalyzedScript,
  sfc: ParsedSfc,
): boolean {
  if (
    analyzed.refs.size > 0 ||
    analyzed.models.size > 0 ||
    analyzed.computeds.size > 0 ||
    analyzed.templateRefs.size > 0 ||
    analyzed.emitEvents.length > 0 ||
    analyzed.hasTopLevelBrowserLogic
  ) {
    return true
  }
  if (!sfc.templateAst) return false
  let found = false
  const scan = (nodes: TemplateChildNode[]): void => {
    for (const n of nodes) {
      if (found) return
      if (n.type === NODE_TYPES.ELEMENT) {
        if (
          n.props.some(
            (p) => p.type === NODE_TYPES.DIRECTIVE && (p.name === 'on' || p.name === 'model'),
          )
        ) {
          found = true
          return
        }
        scan(n.children)
      }
    }
  }
  scan(sfc.templateAst.children)
  return found
}

export function hasAnyRenderBindings(bindings: ComponentRenderBindings): boolean {
  return (
    bindings.textBindings.length > 0 ||
    bindings.htmlBindings.length > 0 ||
    bindings.attrBindings.length > 0 ||
    bindings.showBindings.length > 0 ||
    bindings.modelBindings.length > 0 ||
    bindings.eventBindings.length > 0 ||
    bindings.dynamicIfBlocks.length > 0 ||
    bindings.dynamicForBlocks.length > 0 ||
    bindings.childInits.length > 0
  )
}

export function computeHasInteraction(
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
): boolean {
  return (
    analyzed.refs.size > 0 ||
    analyzed.models.size > 0 ||
    analyzed.computeds.size > 0 ||
    analyzed.templateRefs.size > 0 ||
    analyzed.emitEvents.length > 0 ||
    analyzed.hasTopLevelBrowserLogic ||
    hasAnyRenderBindings(bindings)
  )
}

export function collectRuntimePropNames(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
): Set<string> {
  const referenced = findReferencedIdentifiersInBrowserScript(sfc, analyzed)
  const getterToComp = new Map<string, string>()
  for (const [comp, getter] of analyzed.computedGetterMap ?? []) {
    getterToComp.set(getter, comp)
  }
  const addIds = (expr: string): void => {
    for (const id of extractFreeIdentifiers(expr)) {
      referenced.add(getterToComp.get(id) ?? id)
    }
  }

  for (const b of bindings.textBindings) addIds(b.expr)
  for (const b of bindings.htmlBindings) addIds(b.expr)
  for (const b of bindings.attrBindings) addIds(b.expr)
  for (const b of bindings.showBindings) addIds(b.expr)
  for (const b of bindings.modelBindings) {
    addIds(b.valueExpr)
    addIds(b.assignLhs)
  }
  for (const b of bindings.eventBindings) addIds(b.handlerExpr)
  for (const b of bindings.dynamicIfBlocks) {
    for (const br of b.branches) {
      if (br.condition) addIds(br.condition)
      collectTemplateNodesIds(br.nodes, referenced, new Set())
    }
  }
  for (const b of bindings.dynamicForBlocks) {
    addIds(b.sourceExpr)
    const locals = buildForLocalVars(new Set(), b.valueVar, b.indexVar, b.keyVar)
    collectTemplateNodesIds([b.templateNode], referenced, locals)
  }
  for (const c of bindings.childInits) {
    for (const rp of c.runtimeProps) addIds(rp.expr)
    for (const cb of c.eventCallbacks) addIds(cb.handlerExpr)
  }

  const sigToProp = buildSignalToPropMap(analyzed)
  for (const [sigName, propName] of sigToProp) {
    if (referenced.has(sigName)) referenced.add(propName)
  }

  const { propDerivedConsts } = collectPropDerivedNames(analyzed)
  const maxPasses = propDerivedConsts.size + analyzed.props.length
  for (let pass = 0; pass < maxPasses; pass++) {
    const prevSize = referenced.size
    for (const [constName, initExpr] of propDerivedConsts) {
      if (referenced.has(constName)) addIds(initExpr)
    }
    for (const prop of analyzed.props) {
      if (referenced.has(prop.localName) && prop.defaultExpr) addIds(prop.defaultExpr)
    }
    if (referenced.size === prevSize) break
  }

  const runtimeProps = new Set<string>()
  for (const prop of analyzed.props) {
    if (referenced.has(prop.localName)) {
      runtimeProps.add(prop.localName)
      runtimeProps.add(prop.propName)
      runtimeProps.add(toCamelCase(prop.propName))
    }
  }
  for (const model of analyzed.models.values()) {
    runtimeProps.add(model.propName)
    runtimeProps.add(toCamelCase(model.propName))
  }
  return runtimeProps
}

export function mergePageMeta(base?: PageMeta, override?: PageMeta): PageMeta | undefined {
  if (!base && !override) return undefined
  const merged: PageMeta = {}
  const title = override?.title ?? base?.title
  const description = override?.description ?? base?.description
  const lang = override?.lang ?? base?.lang
  const canonical = override?.canonical ?? base?.canonical
  const locales = override?.locales ?? base?.locales
  if (title !== undefined) merged.title = title
  if (description !== undefined) merged.description = description
  if (lang !== undefined) merged.lang = lang
  if (canonical !== undefined) merged.canonical = canonical
  if (locales !== undefined) merged.locales = locales
  if (base?.meta || override?.meta) {
    merged.meta = { ...base?.meta, ...override?.meta }
  }
  if (base?.links && override?.links) {
    merged.links = [...base.links, ...override.links]
  } else if (override?.links ?? base?.links) {
    merged.links = [...(override?.links ?? base?.links ?? [])]
  }
  return merged
}

export function kebabFromStyleFileName(styleFileName?: string): string | undefined {
  if (!styleFileName) return undefined
  const base = posixBasename(styleFileName.replace(/\\/g, '/'), '.css')
  const kebab = toKebabCase(base)
  return kebab || undefined
}

export function buildLayoutProps(
  rootPrefix: string,
  routePath?: string,
  pageTitle?: string,
): { passed: Record<string, unknown>; runtime: Array<{ key: string; expr: string }> } {
  const passed: Record<string, unknown> = { rootPrefix }
  const runtime: Array<{ key: string; expr: string }> = [
    { key: 'rootPrefix', expr: JSON.stringify(rootPrefix) },
  ]
  if (routePath !== undefined) {
    passed.currentPath = routePath
    runtime.push({ key: 'currentPath', expr: JSON.stringify(routePath) })
  }
  if (pageTitle !== undefined) {
    passed.pageTitle = pageTitle
    runtime.push({ key: 'pageTitle', expr: JSON.stringify(pageTitle) })
  }
  return { passed, runtime }
}

export async function formatCompiledAssets(
  items: CompiledAsset[],
  parser: 'css' | 'js',
  format: FormatOption,
  runtime?: CompilerRuntime,
): Promise<CompiledAsset[]> {
  const out: CompiledAsset[] = []
  for (const item of items) {
    if (!item.code.trim()) continue
    out.push({
      fileName: item.fileName,
      code: await applyFormatOption(item.code, parser, format, runtime),
      ...(item.sourceFile ? { sourceFile: item.sourceFile } : {}),
      ...(item.baseFileName ? { baseFileName: item.baseFileName } : {}),
      ...(item.ownerChains?.length ? { ownerChains: item.ownerChains } : {}),
    })
  }
  return out
}
