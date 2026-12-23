import {
  isComposableName,
  type AnalyzedScript,
  type StaticConstInfo,
} from '../../sfc/analyze-script.js'
import { composableNamingHint, composableNamingMessage } from '../../diagnostics/composable-hint.js'
import { collectPageMetaIdentifiers } from '../../sfc/page-meta/index.js'
import {
  NODE_TYPES,
  type ParsedSfc,
  type TemplateChildNode,
  type TemplateElementNode,
} from '../../sfc/parse.js'
import { VueStaticCompileError } from '../../types.js'
import {
  collectBindingNames,
  extractFreeIdentifiers,
  offsetToLineCol,
  unwrapTsExpr,
} from '../../utils/ast.js'
import { containsRefValue } from '../../utils/eval/serialize.js'
import { isWebGlobalCompileError } from '../../utils/eval/web-globals.js'
import { evaluateStaticExpression } from '../../utils/expr.js'
import type { CompilePageContext } from '../context.js'
import { resolveStaticAssetValue } from '../assets/index.js'
import { parseForDirective } from '../fallthrough/html-anchors.js'

/**
 * Collect identifiers referenced by compile-time static evaluation contexts:
 * template non-event expressions, prop defaults, `staticConsts`, and `ref(...)` initializers
 * (so `ref(ITEMS.length)` can be folded at compile time).
 */
export function collectStaticNeededIdentifiers(
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
): Set<string> {
  const needed = new Set<string>()
  const addExpr = (expr: string | undefined): void => {
    if (!expr) return
    for (const id of extractFreeIdentifiers(expr)) needed.add(id)
  }

  for (const prop of analyzed.props) {
    if (prop.defaultExpr) addExpr(prop.defaultExpr)
  }
  for (const sc of analyzed.staticConsts) {
    addExpr(sc.initExpr)
  }
  for (const refDef of analyzed.refs.values()) {
    addExpr(refDef.initExpr)
  }
  collectPageMetaIdentifiers(analyzed.pageMetaExprs, needed)
  if (sfc.templateAst) {
    collectTemplateStaticIds(sfc.templateAst.children, analyzed.reactiveVarNames, needed)
  }
  return needed
}

function collectTemplateStaticIds(
  nodes: TemplateChildNode[],
  reactiveVars: ReadonlySet<string>,
  out: Set<string>,
): void {
  const addExpr = (expr: string | undefined): void => {
    if (!expr) return
    for (const id of extractFreeIdentifiers(expr)) {
      if (!reactiveVars.has(id)) out.add(id)
    }
  }

  for (const node of nodes) {
    if (node.type === NODE_TYPES.INTERPOLATION) {
      addExpr(node.content.content.trim())
    } else if (node.type === NODE_TYPES.ELEMENT) {
      collectElementStaticIds(node, reactiveVars, out)
    }
  }
}

function collectElementStaticIds(
  el: TemplateElementNode,
  reactiveVars: ReadonlySet<string>,
  out: Set<string>,
): void {
  if (el.isVPre) return
  const addExpr = (expr: string | undefined): void => {
    if (!expr) return
    for (const id of extractFreeIdentifiers(expr)) {
      if (!reactiveVars.has(id)) out.add(id)
    }
  }

  for (const prop of el.props) {
    if (prop.type !== NODE_TYPES.DIRECTIVE) continue
    if (prop.name === 'on' || prop.name === 'model') continue
    if (prop.name === 'for' && prop.exp) {
      try {
        const parsed = parseForDirective(prop, '<v-for>')
        addExpr(parsed.sourceExpr)
      } catch {
        addExpr(prop.exp.content.trim())
      }
      continue
    }
    if (prop.exp) addExpr(prop.exp.content.trim())
  }
  collectTemplateStaticIds(el.children, reactiveVars, out)
}

/**
 * Load only those static data imports actually needed at compile time.
 * Non-JSON local modules referenced solely by browser handlers/functions are skipped here
 * so they are never executed in Node and are bundled cleanly into `assets/js/utils/` (DF-01).
 */
interface DestructuredCallCandidate {
  calleeName: string
  initExpr: string
  statementIndex: number
  boundNames: Set<string>
}

function collectNonComposableLocalImports(analyzed: AnalyzedScript): Set<string> {
  const out = new Set<string>()
  for (const imp of analyzed.staticDataImports) {
    if (imp.assetMode || imp.specifier.endsWith('.json')) continue
    for (const b of imp.bindings) {
      if (!isComposableName(b.localName)) out.add(b.localName)
    }
  }
  return out
}

function findDestructuredNonComposableCalls(
  sfc: ParsedSfc | undefined,
  analyzed: AnalyzedScript,
): DestructuredCallCandidate[] {
  if (!sfc?.scriptAst || sfc.scriptContent === null) return []
  const nonComposable = collectNonComposableLocalImports(analyzed)
  if (nonComposable.size === 0) return []
  const out: DestructuredCallCandidate[] = []
  sfc.scriptAst.body.forEach((stmt, index) => {
    if (stmt.type !== 'VariableDeclaration' || stmt.declarations.length !== 1) return
    const decl = stmt.declarations[0]!
    if (decl.id.type !== 'ObjectPattern' && decl.id.type !== 'ArrayPattern') return
    const init = unwrapTsExpr(decl.init)
    if (!init || init.type !== 'CallExpression' || init.callee.type !== 'Identifier') return
    if (!nonComposable.has(init.callee.name)) return
    const boundNames = new Set<string>()
    collectBindingNames(decl.id, boundNames)
    out.push({
      calleeName: init.callee.name,
      initExpr: sfc.scriptContent!.slice(init.start, init.end),
      statementIndex: index,
      boundNames,
    })
  })
  return out
}

function throwNonSerializableRefError(
  offendingCall: string | undefined,
  fallbackName: string,
  statementIndex: number,
  filePath: string,
  sfc: ParsedSfc | undefined,
): never {
  const subject = offendingCall ? `\`${offendingCall}()\`` : `\`${fallbackName}\``
  const stmt = sfc?.scriptAst?.body[statementIndex]
  const loc =
    stmt && sfc?.scriptContent
      ? (() => {
          const pos = offsetToLineCol(sfc.scriptContent, stmt.start)
          return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
        })()
      : {}
  throw new VueStaticCompileError({
    code: 'NON_SERIALIZABLE_STATIC_VALUE',
    message: `Compile-time evaluation of ${subject} returned a reactive \`Ref\`/\`ComputedRef\`, which cannot be written into static HTML.${composableNamingMessage(offendingCall)}`,
    file: filePath,
    hint: composableNamingHint(offendingCall),
    ...loc,
  })
}

export async function loadNeededStaticData(
  ctx: CompilePageContext,
  sfc: ParsedSfc,
  analyzed: AnalyzedScript,
  filePath: string,
): Promise<Record<string, unknown>> {
  const baseScope: Record<string, unknown> = {}
  if (analyzed.staticDataImports.length === 0) return baseScope

  const neededIds = ctx.withRuntime(() => collectStaticNeededIdentifiers(sfc, analyzed))
  const destructuredNeededCallees = new Set<string>()
  for (const cand of findDestructuredNonComposableCalls(sfc, analyzed)) {
    if ([...cand.boundNames].some((n) => neededIds.has(n))) {
      destructuredNeededCallees.add(cand.calleeName)
    }
  }

  for (const dataImp of analyzed.staticDataImports) {
    if (dataImp.assetMode) {
      const value = resolveStaticAssetValue(
        ctx,
        dataImp.specifier,
        dataImp.cleanSpecifier ?? dataImp.specifier,
        dataImp.assetMode,
        filePath,
        dataImp.statementIndex,
      )
      for (const b of dataImp.bindings) {
        if (b.importedName === 'default') baseScope[b.localName] = value
        else if (b.importedName === '*') baseScope[b.localName] = { default: value }
      }
      continue
    }

    const isJson = dataImp.specifier.endsWith('.json')
    const neededAtCompileTime =
      isJson ||
      dataImp.bindings.some(
        (b) => neededIds.has(b.localName) || destructuredNeededCallees.has(b.localName),
      )

    if (!neededAtCompileTime) {
      continue
    }

    const stmtLoc = (statementIndex: number): { line?: number; column?: number } => {
      const stmt = sfc.scriptAst?.body[statementIndex]
      if (!stmt || !sfc.scriptContent) return {}
      const pos = offsetToLineCol(sfc.scriptContent, stmt.start)
      return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
    }
    if (!ctx.resolver) {
      throw new VueStaticCompileError({
        code: 'RESOLVER_REQUIRED',
        message: `Static data import \`${dataImp.specifier}\` requires a \`resolver\` option in \`compilePage()\`.`,
        file: filePath,
        ...stmtLoc(dataImp.statementIndex),
      })
    }
    const resolved = ctx.resolver.resolveImport(dataImp.specifier, filePath)
    if (!resolved) {
      throw new VueStaticCompileError({
        code: 'STATIC_DATA_NOT_FOUND',
        message: `Cannot find static data module \`${dataImp.specifier}\` imported from ${filePath}.`,
        file: filePath,
        ...stmtLoc(dataImp.statementIndex),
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

/**
 * Evaluate `analyzed.staticConsts` into `scope`.
 * If a `staticConst` calls an external helper that touches browser globals (e.g. `localStorage`)
 * during Node evaluation, demote that statement cleanly back to browser runtime statements
 * without mutating the cached `AnalyzedScript`.
 */
export function evaluateStaticConstsWithDemotion(
  analyzed: AnalyzedScript,
  scope: Record<string, unknown>,
  filePath: string,
  skipNames?: ReadonlySet<string>,
  sfc?: ParsedSfc,
): AnalyzedScript {
  const destructuredCalls = findDestructuredNonComposableCalls(sfc, analyzed)
  if (analyzed.staticConsts.length === 0 && destructuredCalls.length === 0) return analyzed

  const nonComposableLocalImports = collectNonComposableLocalImports(analyzed)
  const probeDestructuredCalls = (): void => {
    for (const cand of destructuredCalls) {
      if (typeof scope[cand.calleeName] !== 'function') continue
      let value: unknown
      try {
        value = evaluateStaticExpression(cand.initExpr, scope, filePath)
      } catch {
        continue
      }
      if (containsRefValue(value)) {
        throwNonSerializableRefError(
          cand.calleeName,
          cand.calleeName,
          cand.statementIndex,
          filePath,
          sfc,
        )
      }
    }
  }

  const remaining: StaticConstInfo[] = []
  const demotedIndices: number[] = []
  const demotedNames = new Set<string>()
  const demotedOrigins = new Map(analyzed.nonStaticBindings)
  const stmtLoc = (stmtIndex: number): { line: number; column?: number } => {
    const stmt = sfc?.scriptAst?.body[stmtIndex]
    if (!stmt || !sfc?.scriptContent) return { line: 1 }
    const pos = offsetToLineCol(sfc.scriptContent, stmt.start)
    return { line: sfc.scriptLineOffset + pos.line, column: pos.column }
  }

  for (const sc of analyzed.staticConsts) {
    if (skipNames?.has(sc.name)) {
      remaining.push(sc)
      continue
    }
    const refs = extractFreeIdentifiers(sc.initExpr)
    const demotedDep = [...refs].find((id) => demotedNames.has(id))
    if (demotedDep) {
      demotedIndices.push(sc.statementIndex)
      demotedNames.add(sc.name)
      const dep = demotedOrigins.get(demotedDep)!
      const loc = stmtLoc(sc.statementIndex)
      const rootCause = dep.rootCause ?? {
        name: dep.name,
        line: dep.line,
        reason: dep.reason,
        ...(dep.browserGlobal ? { browserGlobal: true } : {}),
      }
      demotedOrigins.set(sc.name, {
        name: sc.name,
        line: loc.line,
        column: loc.column,
        reason: `depends on \`${demotedDep}\` (line ${dep.line})`,
        ...(dep.browserGlobal || rootCause.browserGlobal ? { browserGlobal: true } : {}),
        rootCause,
      })
      continue
    }
    const loc = stmtLoc(sc.statementIndex)
    try {
      const value = evaluateStaticExpression(sc.initExpr, scope, filePath, loc.line, loc.column)
      if (containsRefValue(value)) {
        const offendingCall = [...refs].find(
          (id) => nonComposableLocalImports.has(id) && typeof scope[id] === 'function',
        )
        throwNonSerializableRefError(offendingCall, sc.name, sc.statementIndex, filePath, sfc)
      }
      scope[sc.name] = value
      remaining.push(sc)
    } catch (err) {
      if (
        err instanceof VueStaticCompileError &&
        err.diagnostic.code === 'NON_SERIALIZABLE_STATIC_VALUE'
      ) {
        throw err
      }
      if (isWebGlobalCompileError(err)) {
        demotedIndices.push(sc.statementIndex)
        demotedNames.add(sc.name)
        demotedOrigins.set(sc.name, {
          name: sc.name,
          line: loc.line,
          column: loc.column,
          reason: 'accesses browser runtime globals during evaluation (demoted to client runtime)',
          browserGlobal: true,
        })
      } else {
        const offendingCall = [...refs].find(
          (id) => nonComposableLocalImports.has(id) && typeof scope[id] === 'function',
        )
        if (offendingCall && err instanceof VueStaticCompileError) {
          throw new VueStaticCompileError({
            ...err.diagnostic,
            message: `${err.diagnostic.message}${composableNamingMessage(offendingCall)}`,
            hint: composableNamingHint(offendingCall),
          })
        }
        probeDestructuredCalls()
        throw err
      }
    }
  }
  probeDestructuredCalls()

  if (demotedIndices.length === 0) return analyzed

  const nextBrowserIndices = new Set(analyzed.browserStatementIndices)
  for (const idx of demotedIndices) nextBrowserIndices.add(idx)

  return {
    ...analyzed,
    staticConsts: remaining,
    nonStaticBindings: demotedOrigins,
    browserStatementIndices: nextBrowserIndices,
    hasTopLevelBrowserLogic: true,
  }
}
