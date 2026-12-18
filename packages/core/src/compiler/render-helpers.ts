import { posixBasename, posixDirname, posixRelative } from '../utils/path.js'
import type { CompilerRuntime, FormatOption } from '../runtime/adapter.js'
import { VueStaticCompileError, type CompiledAsset, type PageMeta } from '../types.js'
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
} from '../sfc/analyze-script.js'
import { extractFreeIdentifiers } from '../utils/ast.js'
import { collectPropDerivedNames } from '../utils/initial-eval.js'
export { collectPropDerivedNames }
import { toKebabCase, toPascalCase } from '../utils/html.js'
import { evaluateStaticExpression } from '../utils/expr.js'
import { CompilePageContext, type ComponentRenderBindings } from './context.js'

export interface ParsedForExpr {
  valuePattern: string
  indexVar: string | null
  keyVar: string | null
  sourceExpr: string
}

export function parseForExpression(raw: string, file: string, line?: number): ParsedForExpr {
  const match = /^\s*(.+?)\s+(?:in|of)\s+(.+)\s*$/.exec(raw)
  if (!match) {
    throw new VueStaticCompileError({
      code: 'INVALID_V_FOR',
      message: `Invalid \`v-for="${raw}"\` expression. Use \`item in list\` or \`(item, index) in list\`.`,
      file,
      line,
    })
  }

  let lhs = match[1]!.trim()
  const sourceExpr = match[2]!.trim()

  if (lhs.startsWith('(') && lhs.endsWith(')')) {
    lhs = lhs.slice(1, -1).trim()
    const parts = splitTopLevelArgs(lhs)
    return {
      valuePattern: parts[0]!.trim(),
      indexVar: parts[1]?.trim() || null,
      keyVar: parts[2]?.trim() || null,
      sourceExpr,
    }
  }

  return {
    valuePattern: lhs,
    indexVar: null,
    keyVar: null,
    sourceExpr,
  }
}

export function resolveImportedComponent(
  tag: string,
  analyzed: AnalyzedScript,
): { localName: string; specifier: string } | null {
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

export function tryEvalInitialValue(
  expr: string,
  staticScope: Record<string, unknown>,
  analyzed: AnalyzedScript,
): unknown {
  const evalScope: Record<string, unknown> = { ...staticScope }
  for (const [name, refDef] of analyzed.refs) {
    try {
      evalScope[name] = evaluateStaticExpression(refDef.initExpr, evalScope, '<initial>')
    } catch {
      continue
    }
  }
  for (const [name, compDef] of analyzed.computeds) {
    try {
      const unwrapped = compDef.getterExpr.replace(
        /\b([A-Za-z_$][\w$]*)\.value\b/g,
        (m, id: string) => (analyzed.reactiveVarNames.has(id) ? id : m),
      )
      const fn = evaluateStaticExpression(unwrapped, evalScope, '<initial>')
      if (typeof fn === 'function') {
        evalScope[name] = (fn as () => unknown)()
      }
    } catch {
      continue
    }
  }
  try {
    return evaluateStaticExpression(expr, evalScope, '<initial>')
  } catch {
    return ''
  }
}

export function checkDynamicTreeHelpers(
  nodes: TemplateChildNode[],
  bindings: ComponentRenderBindings,
): void {
  for (const n of nodes) {
    if (n.type === NODE_TYPES.ELEMENT) {
      for (const p of n.props) {
        if (p.type === NODE_TYPES.DIRECTIVE && p.name === 'bind' && p.arg) {
          if (p.arg.content === 'class') bindings.needsClassHelper = true
          if (p.arg.content === 'style') bindings.needsStyleHelper = true
        }
      }
      checkDynamicTreeHelpers(n.children, bindings)
    }
  }
}

function splitTopLevelArgs(input: string): string[] {
  const out: string[] = []
  let cur = ''
  let depth = 0
  for (const ch of input) {
    if (ch === '{' || ch === '[' || ch === '(') depth++
    else if (ch === '}' || ch === ']' || ch === ')') depth = Math.max(0, depth - 1)
    else if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  if (cur) out.push(cur)
  return out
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
      if (n.type === 1) {
        if (n.props.some((p) => p.type === 7 && (p.name === 'on' || p.name === 'model'))) {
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

export function computeHasInteraction(
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
): boolean {
  return (
    analyzed.refs.size > 0 ||
    analyzed.computeds.size > 0 ||
    analyzed.templateRefs.size > 0 ||
    analyzed.emitEvents.length > 0 ||
    analyzed.hasTopLevelBrowserLogic ||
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

export function collectRuntimePropNames(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  bindings: ComponentRenderBindings,
): Set<string> {
  const referenced = findReferencedIdentifiersInBrowserScript(sfc, analyzed)
  const addIds = (expr: string): void => {
    for (const id of extractFreeIdentifiers(expr)) referenced.add(id)
  }

  for (const b of bindings.textBindings) addIds(b.expr)
  for (const b of bindings.htmlBindings) addIds(b.expr)
  for (const b of bindings.attrBindings) addIds(b.expr)
  for (const b of bindings.showBindings) addIds(b.expr)
  for (const b of bindings.eventBindings) addIds(b.handlerExpr)
  for (const b of bindings.dynamicIfBlocks) {
    for (const br of b.branches) if (br.condition) addIds(br.condition)
  }
  for (const b of bindings.dynamicForBlocks) addIds(b.sourceExpr)

  // Transitively include props referenced by any prop-derived static consts used in runtime expressions
  const { propDerivedConsts } = collectPropDerivedNames(analyzed)
  for (let pass = 0; pass < propDerivedConsts.size; pass++) {
    for (const [constName, initExpr] of propDerivedConsts) {
      if (referenced.has(constName)) {
        addIds(initExpr)
      }
    }
  }

  const runtimeProps = new Set<string>()
  for (const prop of analyzed.props) {
    if (referenced.has(prop.localName)) {
      runtimeProps.add(prop.localName)
      runtimeProps.add(prop.propName)
    }
  }
  return runtimeProps
}

export async function loadComponentStaticData(
  ctx: CompilePageContext,
  analyzed: AnalyzedScript,
  filePath: string,
): Promise<Record<string, unknown>> {
  const baseScope: Record<string, unknown> = {}
  for (const dataImp of analyzed.staticDataImports) {
    if (!ctx.resolver) {
      throw new VueStaticCompileError({
        code: 'RESOLVER_REQUIRED',
        message: `Static data import \`${dataImp.specifier}\` requires a \`resolver\` option in \`compilePage()\`.`,
        file: filePath,
      })
    }
    const resolved = ctx.resolver.resolveImport(dataImp.specifier, filePath)
    if (!resolved) {
      throw new VueStaticCompileError({
        code: 'STATIC_DATA_NOT_FOUND',
        message: `Cannot find static data module \`${dataImp.specifier}\` imported from ${filePath}.`,
        file: filePath,
      })
    }
    const mod = await ctx.loadStaticDataModule(resolved)
    for (const b of dataImp.bindings) {
      if (b.importedName === 'default')
        baseScope[b.localName] = 'default' in mod ? mod.default : mod
      else if (b.importedName === '*') baseScope[b.localName] = mod
      else baseScope[b.localName] = mod[b.importedName]
    }
  }
  return baseScope
}

export function mergePageMeta(base?: PageMeta, override?: PageMeta): PageMeta | undefined {
  if (!base && !override) return undefined
  const merged: PageMeta = {}
  const title = override?.title ?? base?.title
  const description = override?.description ?? base?.description
  const lang = override?.lang ?? base?.lang
  if (title !== undefined) merged.title = title
  if (description !== undefined) merged.description = description
  if (lang !== undefined) merged.lang = lang
  if (base?.meta || override?.meta) {
    merged.meta = { ...base?.meta, ...override?.meta }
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
    })
  }
  return out
}
